# F2b · ④ 补填自动保存草稿

2026-12-18，待审核。基于 F2 的关口栏和补填页实施。已重建客户端，后端及接口字段均未改动。最终定向前端测试通过，专用 Web 8 个场景通过。

本轮复核修正了三处边界。文字和表格在防抖期内恢复原值时不再发出空保存。旧请求失败时，修正后的新输入仍按自己的防抖时间提交。已自动保存的单位字段被清空后从待入库列表中移除，人员勾选也按最终姓名和来源重新核对。

[自动保存](../../tests/fixtures/f2b/web/02-已自动保存.png) · [完成前勾选](../../tests/fixtures/f2b/web/04-勾选已保留.png) · [双标签冲突](../../tests/fixtures/f2b/web/06-双标签冲突.png) · [已确认](../../tests/fixtures/f2b/web/08-确认后手动保存.png)

## 保存时机与请求

仅当页面就绪且允许编辑、项目停在④且④未确认时启用自动保存。关口栏摘要后显示保存状态，已删除“保存草稿”。勾选文案为“完成补填时存入资料库，下次自动填”。

| 场景 | 时机 | 项目和资料库写入 |
| --- | --- | --- |
| 文字、表格、原件、岗位和撤销留空 | 最后一次改动后 1500 毫秒。只搜索、筛选、勾选入库或打开页面均不生成草稿 | `saveFill` 仅传本地改动的 `values`、`expected`、`undo`、`tableEdits`、`originalEdits`、`rolePeople`。固定 `store: false`、`people: []`、`allBlank: false`。未改动的会话提议仍待人工确认 |
| 切换章节、离开页面 | 有改动时立即保存。应用内跳转等保存结束，失败时留在本页。页面隐藏、pagehide 或卸载时也触发保存 | 仍只存项目草稿。离开文档时新发出的请求使用 fetch keepalive |
| 在途、busy、AI 起草 | 只允许一个保存请求。到期时若上一笔还未返回则等待，重新核对计时器后再发。起草简历走既有 busy 动作，结束后再处理到期保存 | 自动保存期间输入框可继续使用。完成按钮在保存期间禁用，避免并发写入 |
| 完成补填并点“继续” | 保存成功后确认④。默认直达⑥，选⑤时传 `review: true`。顶部“先做审查（可选）”沿用完成并审查分支 | 合并本次改动、待确认提议以及本页已自动保存且勾选入库的单位值。按勾选组装 `store`、`people`，`allBlank: false` |
| 未填的留空并批注 | 同一次保存兑现入库选择，沿用原行为，不自动过关 | 同完成分支的入库规则，`allBlank: true` |
| ④ 已确认 | 不启动自动保存，修改后手动点“保存修改”，提示会重跑下游 | 只保存项目修改，`store: false`、`people: []`。此状态没有完成入库操作，隐藏入库勾选 |

入库意愿只保存在当前页面。自动保存和切章均保留勾选，刷新或离开后不持久化这些选择。成功写入项目的值可以重新打开查看。浏览器强制终止或断网时无法保证最后一笔已送达。

## 快照与冲突

- [useFillSave.js](../preview/src/useFillSave.js) 统一管理防抖、串行写入、忙碌等待和离开前保存。每次编辑创建新条目。请求发出时保留不可变快照，回读成功后仅删除仍与快照相同的值或对象引用。撤销留空按字段做差集。未发送的字段保持原有预期值。
- 同一字段在途再改，下一笔 `expected` 使用上一笔实际提交且去掉首尾空白的值。表格同时更新 `value` 和 `blank`，原件沿用上一笔手选内容，恢复建议后预期为 `null`。避免用轮询读到的其他标签新值冒充本页预期。
- [WrittenPages.js](../preview/src/WrittenPages.js) 将勾选与待保存改动分开。后端仅从当次 `values` 收取可入库单位字段，因此按本页自动保存过的 `can_store` 字段保留值，完成时连同预期值一起提交。表格人员按稳定的姓名单元格编号保留勾选，完成时从所有章节的最新表格取人，避免使用勾选时的旧姓名。
- [client-main.js](../preview/src/client-main.js) 让补填保存直接调用既有 `saveFill` RPC，避免通用动作锁住输入及吞掉失败原因。写入成功后用 `fill` 回读，通过既有版本比较更新页面。时间取浏览器本地时间。若写入成功但回读失败，提示“已保存，重新读取失败”，重试只回读已写的快照，新改动随后单独保存，避免重复入库。
- 遇到 `expected` 不符、“已修改，请刷新”“已经变化，请刷新”或原件、表格的同类冲突，显示“内容已在别处更改，未保存的改动保留在本页”和“刷新”。保留当前编辑，停止定时器、自动重试和完成提交。点“刷新”后丢弃本页未保存输入并重新从项目读取。其他自动写入失败显示“自动保存失败”和“重试”，也可继续输入触发下一次防抖。若普通写入或回读失败时已有更新的输入，只处理更新的快照。若是冲突，即使已输入新值也会停止，保留本页内容，等待主动刷新。
- [written.css](../preview/src/written.css) 调整摘要后状态及操作样式。未新增依赖，未新增后端版本或时间字段。

## 定向前端测试

在本地原有 [client.test.mjs](../bidflow/test/client.test.mjs) 的④用例内使用 Node 假定时器、可延后返回的保存桩和真实组件渲染。覆盖 1499/1500 毫秒边界、撤回文字和表格输入、仅勾选不写、入库分离、在途文字及表格输入、同字段预期更新、忙碌延后、切章与离开、冲突停存、写失败重试、回读失败不重复写、两条完成路径、留空入库、确认后手动保存。额外模拟了旧请求在新输入 600 毫秒、1600 毫秒后分别失败，以及先写成功后回读失败、冲突期间轮询读到另一标签内容等情况。已确认手动保存仍由原用例写入临时上海银行副本并核对表格。

```sh
export WS="$PWD/tests/.dsh-web/workspace" DSH_HOME="$PWD/tests/.dsh-web" PYTHONDONTWRITEBYTECODE=1
export TMPDIR="$WS/F2b/tmp" BIDFLOW_PROJECTS="$WS/projects" BIDFLOW_LIBRARY="$WS/library"
export BIDFLOW_WIKI="$WS/wiki" BIDFLOW_PENDING="$WS/pending" BIDFLOW_EVAL="$WS/eval"
mkdir -p "$TMPDIR"
npm --prefix plugin/preview run build
node --test --test-name-pattern='④补填、成品及逐章批注' plugin/bidflow/test/client.test.mjs
```

[构建输出](../../tests/fixtures/f2b/build.log) · [测试输出](../../tests/fixtures/f2b/client.log)

```text
已生成插件客户端（13,869,312 字节）。
✔ ④补填、成品及逐章批注静态渲染使用上海银行夹具 (2168.270041ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 2313.190541
```

## 专用 DSH Web 实测

本轮核对父子进程、启动参数、工作目录、DSH_HOME、BIDFLOW 路径和监听端口后，停止专用实例 PID 22299。确认旧进程退出及端口释放后，在仓库根目录执行 `./tests/dsh-web.command`。新监听进程 PID 25701，仍为默认 `127.0.0.1:3080`。[进程核验记录](../../tests/fixtures/f2b/instance.log)

[浏览器核验脚本](../../tests/fixtures/f2b/web.mjs) 以 `node tests/fixtures/f2b/web.mjs <任务名>` 运行，从标准输入读取当次启动的本地访问地址。Chrome 打开专用实例的 bidflow。各场景只操作工作区内从 `F2·补填核对` 或 `F2·直达终稿` 新建的带独立后缀的 F2b 副本，未复用之前已经写过的项目。各次核验均比对了 F2 来源副本全文件内容摘要。项目保持暂停，完成分支只验证到④确认，审查及合册仍为 waiting。

| 场景与日志 | 结果 | 截图 |
| --- | --- | --- |
| [draft](../../tests/fixtures/f2b/draft.log) | 人员表输入再清空，静置 1.75 秒零次写入。另填邮箱，看到保存时间后整页刷新，重新打开项目，邮箱与项目文件一致 | [未保存](../../tests/fixtures/f2b/web/01-未保存.png) · [已自动保存](../../tests/fixtures/f2b/web/02-已自动保存.png) · [刷新回读](../../tests/fixtures/f2b/web/03-刷新仍在.png) |
| [store](../../tests/fixtures/f2b/store.log) | 单位信息和新增负责人均勾选。自动保存后两项仍勾选，点“继续”才写入资料库，随后④确认 | [勾选保留](../../tests/fixtures/f2b/web/04-勾选已保留.png) · [完成后](../../tests/fixtures/f2b/web/05-完成后入库.png) |
| [conflict](../../tests/fixtures/f2b/conflict.log) | 两个标签以同一个预期值改同一邮箱。后一标签被拒收，继续输入再等 2.1 秒无第三次写入。点刷新后读到第一标签的值 | [冲突](../../tests/fixtures/f2b/web/06-双标签冲突.png) · [刷新](../../tests/fixtures/f2b/web/07-冲突刷新.png) |
| [confirmed](../../tests/fixtures/f2b/confirmed.log) | 已确认副本输入后等待 2.5 秒，零次保存，项目内容摘要不变，“保存修改”可用 | [确认后手动保存](../../tests/fixtures/f2b/web/08-确认后手动保存.png) |
| [during](../../tests/fixtures/f2b/during.log) | 将第一笔真实请求延后 2300 毫秒再放行。新输入在等待期间未并发。第二笔带第一笔的预期值，最后输入与落盘一致 | [在途输入](../../tests/fixtures/f2b/web/09-在途输入.png) |
| [failure](../../tests/fixtures/f2b/failure.log) | 输入 2001 字触发引擎长度校验，显示失败与重试。静置不重发。第二次输入 2002 字，让请求延迟 2300 毫秒，在途时改为有效值。第二次被拒收后，第三笔正常落盘 | [失败与重试](../../tests/fixtures/f2b/web/10-失败与重试.png) |
| [leave](../../tests/fixtures/f2b/leave.log)、[reload](../../tests/fixtures/f2b/reload.log) | 分别在防抖到期前切章、跳到进度页、立即刷新，三次均回读到刚输入的值 | 见两份日志 |

**资料库隔离证据**　本轮只为入库核对创建了专用测试主体，先在副本档案里设置“旧认证”。编辑前、自动保存后和打开完成对话框尚未点“继续”时，138 个文件的路径及内容 SHA-256 汇总均为 `d7efc1813aa948c9519fe2df8a64759607284b6be020d125bb8bb9b15cd97c68`。自动保存的 `store=false`、`people=[]`。完成时同一次保存传入 `store=true`、单位字段“F2b测试认证”和人员“测试成员mxt08syk”。完成后共 139 个文件，仅更新了本轮测试主体档案并新增测试人员记录，默认公司档案未变。详见 [store 日志](../../tests/fixtures/f2b/store.log)。

未修改真实项目、真实资料库、评测目录或真实 wiki。未调用模型，AI 延后使用 busy 桩核对。未跑 Python 测试、suites.sh 或全流程，未改模型通道或密钥，未操作权限弹窗。测试及截图仅保留本地，未暂存或提交 Git。

**F2b 已完成，等待审核。**
