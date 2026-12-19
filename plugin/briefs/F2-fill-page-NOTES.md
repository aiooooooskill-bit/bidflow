# F2 · ④ 补填页与通用关口栏

2026-12-18，待审核。按[任务书](F2-fill-page.md)完成 F2，保留手动“保存草稿”。F2b 自动保存尚未实施。

## 审核入口

[④ 补填全页](../../tests/fixtures/f2/web/01-补填关口.png) · [按章筛选](../../tests/fixtures/f2/web/02-团队筛选.png) · [完成对话框](../../tests/fixtures/f2/web/08-默认终稿.png) · [③ 资料](../../tests/fixtures/f2/web/11-资料关口.png) · [④ 已确认](../../tests/fixtures/f2/web/12-补填已确认.png)

专用 Web 的 `F2·补填核对` 仍停在 ④，`F2·资料选用` 停在 ③。另两份副本分别走过一次完成分支。可以回到 `F2·直达终稿` 或 `F2·先做审查` 的 ④ 查看确认态。

## 文件和交互

依据[交互原型](../design/v3-interactive/index.html)的 gateBar、g4、finish 和[差异记录第二节](../docs/UI-V2-GAP.md)，复用现有原件、字段、人员、表格和对话框组件。

| 文件 | 改动 |
| --- | --- |
| [GateBar.jsx](../preview/src/GateBar.jsx)、[client-main.js](../preview/src/client-main.js) | 将 F1 六关口清单和取号函数移到共用模块，流程导航和关口栏共用一份编号。当前关口用暖色，已确认或自动通过显示确认态及下游重跑提示，跳过时显示“本轮已跳过”。 |
| [OrganizationPages.js](../preview/src/OrganizationPages.js)、[organization.css](../preview/src/organization.css) | ③ 只替换关口栏，删除原私有组件及其专用样式。摘要和确认动作沿用原逻辑。 |
| [WrittenPages.js](../preview/src/WrittenPages.js)、[written.css](../preview/src/written.css) | ④ 顶部放关口栏及项目设置入口，左侧放搜索和章节导航。右侧依次显示原件、项目负责人、实施团队、按章分组的其他待补和 Word 提示。团队表显示岗位、姓名、职称、操作，学历等字段仍可展开。保留选人、履历、存入人员或单位资料、撤销留空、失效提示和成品链接。窄窗口中章节导航置于内容上方。 |
| [OriginalPositions.jsx](../preview/src/OriginalPositions.jsx) | `originalRows` 统一生成计数和列表所用的预览。默认折叠已处理且没有提醒的行，搜索、来源定位及本轮改选仍可看到相关行。技术信息收进“查看依据”。 |
| [client.js](../bidflow/client.js) | 由现有 esbuild 脚本重建，13,863,419 字节。 |
| [client.test.mjs](../bidflow/test/client.test.mjs) | 直接修改本地原有③、④用例。覆盖三种关口状态、计数、组件顺序、章节过滤、原件提示、人员表、项目设置、两种完成动作、留空及底部文案。 |

**保存与完成**　“保存草稿”调用既有 `saveFill`，保留 F2 原有的入库勾选语义。“未填的留空并批注”仍只保存并传 `allBlank: true`。“先做审查（可选）”直接保存并选择审查。点“完成补填”时通过既有只读 `partial` 请求取 `ledger.total`，不以返回的前 50 条明细长度代替总数。取消不保存。继续调用现有 `advanceFill`，先 `saveFill`，再 `gate(4)`。默认直达⑥，选择⑤时传 `review: true`。已确认后保留手动保存和下游重跑提示。后端、接口字段与依赖均未变更。

## 原件功能对照

| 既有能力 | F2 保留方式与证据 |
| --- | --- |
| 逐行带入业绩合同及页码 | 继续按所在表、`caseRows` 和本主体来源匹配 `casePreviews`。前端用例核对第 2 行取第 1、3 页，第 1 行不会串入。网页显示两个独立业绩行号。 |
| 随表人员按行及证件类型取证 | 继续按 `personRows`、人员来源与后端限定的 `documents` 过滤，表内变动同步更新预览。[项目团队](../../tests/fixtures/f2/web/02-团队筛选.png)显示第 1 行、职业资格证书。 |
| 改选、页码校验、留空、恢复建议 | 沿用 ChangeOriginal、页码范围和重复校验、发票选项以及 `signature`、`expected`。实点[改选](../../tests/fixtures/f2/web/04-改选页码.png)、[指定第 1 页](../../tests/fixtures/f2/web/05-已改选.png)、[留空](../../tests/fixtures/f2/web/06-已留空.png)、恢复建议。此组操作仅核对页面状态，保留原始待审副本。 |
| 同页双面、财报缺年 | 原有面别提示、人工确认与不裁切说明保留。按原 `status` 和 `warning` 显示，财报可用但缺年时仍不折叠。前端测试用固定返回值核对两类提醒。 |
| 过期、缺发票、失效 | 过期证件在选用页和改选窗口均提醒。缺发票仍随合同显示，失效提示仍按资料编号和 token 校验。过期与缺发票的可用项保持可见。[过期证件](../../tests/fixtures/f2/web/03-查看依据.png)和缺发票静态断言已核对。 |
| ③ 同名预填、手选、原建议、资料库没有 | 保留原标识、建议和资料状态。手选测试证书下方显示“原建议 · 资料库没有”。 |
| 无效答卷、模板原文、来源定位 | 无效状态直接可见，位置编号、原始表头、合同取页依据、模板原文及模型原答按已有数据在[查看依据](../../tests/fixtures/f2/web/03-查看依据.png)中展开。保留来源定位。 |

## 计数

- 关口栏、“全部”和完成对话框取整页待补处数。每章只算本章。搜索或选章只过滤展示，操作仍针对全页。普通文字按各章出现次数累计，跨章同名字段共用一个值。表格按未填、未留空的可补单元格占位累计。已留空的文字或单元格在撤销后重新计入。
- 每个未匹配、不可用且未跳过、未手动留空的原件位置计 1 处。改选或留空后扣除，恢复建议待重核时计回。随表行按当前选用预览更新。已可用但有过期、财报或缺发票提醒的行保留可见，不重复计为未填。
- 底部只统计 `price` 和 `page`，保留各章“去成品看”。上海银行夹具另有 5 处标为 `word=original` 且没有可改选位置的正文提示，单列在“正文中的证明材料提示”并可去成品核对。未将它们算入页内可补项或报价、页码。
- 上海银行原有成品总数 309 处，拆为页内 235 处（含 7 处原件）、报价和页码 69 处、正文证明材料提示 5 处。Web 副本为 21 处（项目团队 9、同类项目业绩 8、认证与服务承诺 4、商务报价 0），另有 2 处报价和页码。改选首处原件后整页 21 → 20、所在章 4 → 3，恢复建议后回到 21。

## 定向验证

在仓库根目录运行。测试用例的临时文件和项目副本都在专用工作区内。

```sh
export WS="$PWD/tests/.dsh-web/workspace" DSH_HOME="$PWD/tests/.dsh-web" PYTHONDONTWRITEBYTECODE=1
export TMPDIR="$WS/F2/tmp" BIDFLOW_PROJECTS="$WS/projects" BIDFLOW_LIBRARY="$WS/library"
export BIDFLOW_WIKI="$WS/wiki" BIDFLOW_PENDING="$WS/pending" BIDFLOW_EVAL="$WS/eval"
mkdir -p "$TMPDIR"
npm --prefix plugin/preview run build
node --test --test-name-pattern='插件主页面渲染两套项目夹具|④补填、成品及逐章批注' plugin/bidflow/test/client.test.mjs
```

[构建输出](../../tests/fixtures/f2/build.log) · [前端输出](../../tests/fixtures/f2/client.log)

```text
已生成插件客户端（13,863,419 字节）。
✔ 插件主页面渲染两套项目夹具副本的进度、原文、解读、目录、项目设置和资料 (3614.553333ms)
✔ ④补填、成品及逐章批注静态渲染使用上海银行夹具 (1844.200458ms)
ℹ tests 2
ℹ suites 0
ℹ pass 2
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 5601.275583
```

### 专用 DSH Web

重启前通过父子进程、工作目录、DSH_HOME、五个 BIDFLOW 路径和监听端口核实专用实例。停止原 PID 2909 并确认端口释放，执行 `./tests/dsh-web.command`。网页核查后收起了原件表中的重复章名和表头细节，最终构建后再次按同样步骤从 15155 重启至 17597。仅监听默认 `127.0.0.1:3080`。[实例核验](../../tests/fixtures/f2/instance.log)

用 `.venv/bin/python -B -m tests.fixtures.f2.prepare` [新建四份固定状态副本](../../tests/fixtures/f2/prepare.py)，沿用 F1 到期核对副本中的原文、解析、测试主体和证书。写入固定台账及随表答卷，全部设置为 `paused`。[准备记录](../../tests/fixtures/f2/prepare.log)

[浏览器脚本](../../tests/fixtures/f2/web.mjs)用 Chrome 打开此实例的 bidflow。分别运行 `node tests/fixtures/f2/web.mjs <任务名>`，从标准输入读取本次启动给出的本地访问地址。没有替换 RPC 响应。写请求仅放行对应暂停副本的保存和④确认。两份完成副本各确认一次。

| 任务及输出 | 实测 | 截图 |
| --- | --- | --- |
| [layout](../../tests/fixtures/f2/layout.log) | 章节计数、原件筛选与折叠、改选、留空、恢复建议、搜索、底部展开和跳成品均通过 | [全页](../../tests/fixtures/f2/web/01-补填关口.png) · [团队](../../tests/fixtures/f2/web/02-团队筛选.png) · [依据](../../tests/fixtures/f2/web/03-查看依据.png) · [弹窗](../../tests/fixtures/f2/web/04-改选页码.png) · [改选](../../tests/fixtures/f2/web/05-已改选.png) · [留空](../../tests/fixtures/f2/web/06-已留空.png) · [底部](../../tests/fixtures/f2/web/07-底部提示.png) |
| [dialog](../../tests/fixtures/f2/dialog.log) | 显示 4 条要求与 21 处待补，取消后无写请求 | [默认选项](../../tests/fixtures/f2/web/08-默认终稿.png) |
| [direct](../../tests/fixtures/f2/direct.log) | 先保存再确认④，项目事件与状态均为 `review=false` | [直达终稿](../../tests/fixtures/f2/web/08-默认终稿.png) · [确认后](../../tests/fixtures/f2/web/10a-选择终稿后.png) · [返回④](../../tests/fixtures/f2/web/12-补填已确认.png) |
| [review](../../tests/fixtures/f2/review.log) | 先保存再确认④，项目事件与状态均为 `review=true` | [先做审查](../../tests/fixtures/f2/web/09-选择审查.png) · [确认后](../../tests/fixtures/f2/web/10b-选择审查后.png) |
| [pick](../../tests/fixtures/f2/pick.log) | ③ 等你处理、原摘要、确认按钮及测试证书过期提醒可见 | [资料页](../../tests/fixtures/f2/web/11-资料关口.png) |

两条完成路径均验证到确认④及分支落盘。审查、归组、重写、复审和合册仍为 `waiting`。网页副本未添加人员或业绩素材，实际带入后的证件和合同页次由前端用例的固定数据核对。没有调用模型、运行全流程、执行 suites.sh 或 Python 测试，没有更改模型通道或密钥、操作权限弹窗、修改已有项目或真实资料。测试和证据仅保留本地，未暂存或提交 Git。

**停在 F2，等待审核。**
