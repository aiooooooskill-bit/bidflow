# F12 进度页改版审核记录

2026-12-19，按本次指令给出的 F11 审核结论执行。[任务书](F12-progress-page.md) · [v3 原型 progress()](../design/v3-interactive/index.html#L374) · [④ 并排图](../../tests/fixtures/f12/web/compare-04-fill.png) · [故障与任务表](../../tests/fixtures/f12/web/09-error-details.png) · [全部实拍缩略图](../../tests/fixtures/f12/web/overview.png)

首屏保留当前操作和六个关口。右栏提供投标人、文件、运行状态。正常时“运行详情”收起，有失败时打开并选中失败步骤。已重建 [client.js](../bidflow/client.js)，待审核。

## 功能去向

| 原位置 | 现位置与行为 |
| --- | --- |
| 左栏 CurrentGate 仅在关口出现 | [ProgressStatus](../preview/src/client-main.js#L1077) 在四种状态下共用 [GateBar](../preview/src/GateBar.jsx)。关口沿用 F2 的“人工关口 N · 等你处理”、名称、说明和原有跳转。未传关口编号时只渲染标题、说明和操作。 |
| ④ 快捷键原来只调 gate | [留空并批注，继续](../preview/src/client-main.js#L2138) 在点击时读取 ④ 的补填草稿与原值，经同一个 saveFill 提交 allBlank、values 和 expected。成功后调用既有 gate 选择直接合册，review 为 false。保存冲突不放行。快捷键只写项目，不向资料库入库。是否自动运行继续由原来的 run_intent 决定。 |
| 项目头的继续、更多菜单中的登记投标结果 | 两个原入口保留。运行时状态卡显示当前步骤和下一关口提示。暂停时提供“继续”，调用 run 的 resume。终稿卡提供“登记投标结果…”，打开同一登记框。 |
| 四张阶段卡占据左栏 | [流程卡](../preview/src/client-main.js#L1095) 展示六行可点击的关口，已确认与自动通过用绿勾，当前用橙色圆点。待进行、已跳过分开标记，⑤ 跳过写“本轮已跳过”。 |
| 投标人信息在项目设置 | 右栏首卡展示主体、授权代表与日期。代表明确选“不委托”才显示“法定代表人亲自签署”。“修改…”跳 bidder。缺值显示横线。 |
| 文件卡原有三类文件和独立的补充文件行 | [三行文件](../preview/src/client-main.js#L1206) 保留 F9 的 openOriginal。单原件预览，多原件去文件页。补充文件入口在首行下，单件预览、多件去文件页。解读产出进①，草稿或终稿进成品并定位首处。项目头的原文菜单、包与多文件入口不变。 |
| 独立总控会话卡 | 移除。右栏状态点旁说明当前状态，“在对话里看”调用 openSession，项目头“打开总控会话 ↗”保留。 |
| 左栏阶段与子任务表，右栏本次运行 | [运行详情](../preview/src/client-main.js#L1267) 开关在运行状态卡里，用 aria-expanded 和 aria-controls 关联下方跨两栏的明细，避免把四阶段和五列表格挤进 300px 侧栏。解读、组织、写作、合册保留全部步骤，回写、复审各自展示。子任务可以展开余下已完成项，保留重试和按步骤重跑。开始、最近活动、子任务总数、事件数和项目训练样本在表后。 |
| 会话卡内的最近错误、表头重试与重跑 | [红色出错卡](../preview/src/client-main.js#L1227) 和表头共用 StepActions。原 requeue 只可重排 gave_up，有可重排项时启用。重跑打开原有确认框。切换到失败步骤时默认展开，阶段标红，任务表优先列出失败项。手动收起后同一次失败的轮询不会强制再展开。 |

只在进度页调整卡片、行距、圆点、窄屏和详情布局，复用 F11 的卡、按钮、表格、字号与颜色变量。未新增依赖。

## 取数与边界

[进度页说明](../preview/src/client-main.js#L1065) 只读原有 status 返回。原有 tasks 仍只请求一个步骤，故障优先，其次按当前关口或执行步骤选取。没有为了文案新增逐关口请求。[网页请求记录](../../tests/fixtures/f12/web.log)只出现 statistics、status、tasks。

| 关口 | 来源与显示规则 |
| --- | --- |
| ① | ledger_count 来自 out/ledger.json，解读份数按 views 中 01–09 前缀统计，不计目录等其他产出。 |
| ② | outline_volumes、outline_chapters 来自已有的 out/outline.json 卷和章，和招标原文章数分开。 |
| ③ | body_sections 为 out/sections.json 的正文节数，不把它当作成功选材数。 |
| ④ | 沿用 holes 的 count 合计与涉及章数。有正文且无待补时显示 0 处。 |
| ⑤ | review_groups 统计本轮 review-groups.json 的组数。跳过提示优先。 |
| ⑥ | 剩余检查项需要运行递交检查逻辑，未在轮询中计算。流程行只显示状态。停在⑥时状态卡使用原有关口说明。 |

[project_details](../../bid/engine.py#L702) 增补上述五个计数和 agent_name、bid_date。复用 build.bidder_info 里的有效姓名和日期，把同一组数据和已读取正文传给 unresolved。主体取 meta.bidder，是否亲签看 meta.representative.id。缺产出时相应说明留空。

失败有两种计数来源。

- 交卷核对失败采用 tasks 里的 attempt 减一，原因用 missing 的未通过项数。多步失败时按步骤顺序先定位第一步。子任务数按各步骤各状态的计数合计，事件数仍取 events。
- 运行报错时优先选实际报错步骤。因租题释放后会回到 pending，不能用任务尝试数推断调用重试。[model.js](../bidflow/host/model.js#L79) 在原有最后一次失败时给错误附加重试次数，[scheduler.js](../bidflow/host/scheduler.js#L7) 的运行快照增加 failedStep、autoRetries，原因仍取 recentError。没有具体任务的执行错误按活动步骤定位。重试间隔、次数上限、领题、释放、重跑、放行、登记和留空的后端逻辑均未调整。

## 定向验证

[初次检索](../../tests/fixtures/f12/grep.log) 和 [更新后检索](../../tests/fixtures/f12/grep-after.log) 涵盖两条指定用例以及 ④ 静态渲染用例中的成品跳转断言。其余命中为首页统计、项目头、通知或注释。[客户端测试](../bidflow/test/client.test.mjs)、[Host 测试](../bidflow/test/host.test.mjs) 和 [Shell 测试](../../tests/test_shell.py) 均在本地原文件更新。

```sh
d=tests/fixtures/f12
export TMPDIR="$PWD/$d/tmp" PYTHONDONTWRITEBYTECODE=1
grep -n "进度\|Progress\|子任务\|阶段" plugin/bidflow/test/*.mjs
npm --prefix plugin/preview run build
shasum -a 256 plugin/bidflow/client.js
node --test --test-name-pattern='^(插件主页面渲染两套项目夹具副本的进度|项目头原文 ▾、进度文件卡和文件页|④补填、成品及逐章批注静态渲染)' plugin/bidflow/test/client.test.mjs 2>&1 | tee "$d/client.log"
node --test --test-name-pattern='^(真实引擎从 Word 跑到解读产出|模型失败间隔三秒重试|表格产出和 Word 下载|会话通知按项目串行|局部运行仅报错|通过 RPC 重排放弃题|先读 Word 段章数|Host 和工具共享关口|项目夹具副本读取原文|目录 RPC 在夹具副本|项目设置和③ RPC|⑤⑥与分册 RPC)' plugin/bidflow/test/host.test.mjs 2>&1 | tee "$d/host.log"
PYTHONPATH=tests .venv/bin/python -m unittest -v test_shell test_engine 2>&1 | tee "$d/python.log"
```

| 项目 | 最终输出 |
| --- | --- |
| [构建](../../tests/fixtures/f12/build.log) · [SHA-256](../../tests/fixtures/f12/build.sha) | 已生成插件客户端，13,877,711 字节 |
| [客户端](../../tests/fixtures/f12/client.log) | tests 3，pass 3，fail 0，skipped 0，12353.461667 ms |
| [Host](../../tests/fixtures/f12/host.log) | tests 12，pass 12，fail 0，skipped 0，63862.773584 ms |
| [Python](../../tests/fixtures/f12/python.log) | Ran 25 tests in 4.772s，OK |

客户端验证了关口、运行、暂停、已确认终稿，④ 先保存再放行与保存失败阻断，六行跳转和跳过，委托与亲签，原文、补充文件、解读和成品分流，对话、登记、继续，展开与收起、红卡和表头两组回调，以及并行步骤中按实际报错步骤定位。Host 用例验证了放弃题第三次尝试后重排、调用失败等待约三秒重试一次、暂停和继续、重跑与登记。调用测试使用本地固定响应。

[客户端首轮](../../tests/fixtures/f12/client-first.log) 的红卡标题断言漏掉了加粗结束标签，已修正。[Host 首轮](../../tests/fixtures/f12/host-first.log) 有四个过时的夹具假设。为并行的重点提示提供确定性答卷，按章节角色筛选领题和重试记录，核对两次调用与时间差。③ 撤销用例改为实际支持的“指定 → 留空 → 撤销”，核对恢复为指定。

## 专用 Web

[进程记录](../../tests/fixtures/f12/instance.log) 确认原实例为 43956。沿用 [既有核验脚本](../../tests/fixtures/f10/instance.command)，执行时仅把日志目录换为 F12。每次均先核对 npm 父进程、DSH Web 命令、cwd、DSH_HOME、五个测试目录和监听端口，停止并等端口释放后在仓库根目录执行 `./tests/dsh-web.command`。两轮构建后依次为 53510、55716，均使用 127.0.0.1:3080。最终实例保留运行。

[造错脚本](../../tests/fixtures/f12/error.mjs) 仅从 F9·资料·648806 新复制一次，不复制会话绑定。在新副本 F12·写作失败·只读核验 设置 V1C06 第三次尝试为 gave_up，保持暂停。[造错记录](../../tests/fixtures/f12/error.log) · [浏览器脚本](../../tests/fixtures/f12/web.mjs) · [实拍日志](../../tests/fixtures/f12/web.log) · [原型日志](../../tests/fixtures/f12/prototype.log) · [并排图生成](../../tests/fixtures/f12/compare.mjs) · [尺寸校验](../../tests/fixtures/f12/compare.log)

```sh
d=tests/fixtures/f12
# 仅首次生成失败副本，脚本拒绝覆盖
node "$d/error.mjs"
# 核验并重启专用实例
zsh -c "$(sed 's|^d=tests/fixtures/f10$|d=tests/fixtures/f12|' tests/fixtures/f10/instance.command)" tests/fixtures/f10/instance.command restart
# 在另一终端核验新进程并截图
zsh -c "$(sed 's|^d=tests/fixtures/f10$|d=tests/fixtures/f12|' tests/fixtures/f10/instance.command)" tests/fixtures/f10/instance.command
node "$d/web.mjs" prototype
node "$d/web.mjs" 01-read 02-outline 03-pick 04-fill 05-review 06-final 07-paused 08-done 09-error 2>&1 | tee "$d/web.log"
node "$d/compare.mjs" | tee "$d/compare.log"
```

| 场景 | DSH Web | 原型并排图 |
| --- | --- | --- |
| ① 解读，台账 497 条和 9 份解读 | [实拍](../../tests/fixtures/f12/web/01-read.png) | [对比](../../tests/fixtures/f12/web/compare-01-read.png) |
| ② 目录，已有条目归章失败，自动重试 0 次 | [实拍](../../tests/fixtures/f12/web/02-outline.png) | [对比](../../tests/fixtures/f12/web/compare-02-outline.png) |
| ③ 资料，正文 4 节 | [实拍](../../tests/fixtures/f12/web/03-pick.png) | [对比](../../tests/fixtures/f12/web/compare-03-pick.png) |
| ④ 补填，23 处待补、4 章，亲签与快捷操作 | [收起](../../tests/fixtures/f12/web/04-fill.png) · [展开](../../tests/fixtures/f12/web/04-fill-details.png) · [700px](../../tests/fixtures/f12/web/04-fill-700.png) | [对比](../../tests/fixtures/f12/web/compare-04-fill.png) |
| ⑤ 审查，7 组结论 | [实拍](../../tests/fixtures/f12/web/05-review.png) | [对比](../../tests/fixtures/f12/web/compare-05-review.png) |
| ⑥ 确认终稿 | [实拍](../../tests/fixtures/f12/web/06-final.png) | [对比](../../tests/fixtures/f12/web/compare-06-final.png) |
| 暂停，⑤ 本轮已跳过 | [实拍](../../tests/fixtures/f12/web/07-paused.png) | 原型未提供独立的暂停主卡 |
| 已确认终稿，登记入口 | [实拍](../../tests/fixtures/f12/web/08-done.png) | [对比](../../tests/fixtures/f12/web/compare-08-done.png) |
| 写作失败，红卡显示重试 2 次，失败子任务置顶 | [红卡](../../tests/fixtures/f12/web/09-error.png) · [自动展开详情](../../tests/fixtures/f12/web/09-error-details.png) | [对比](../../tests/fixtures/f12/web/compare-09-error.png) |

[第一次网页检查](../../tests/fixtures/f12/web-first.log) 选用的 W2 目录旧副本缺少 focus，未能返回任务。保留原样，改用可读取的 F9 目录副本。最终共 12 张实拍、8 张原型和 8 张并排图。并排图左侧为带宿主栏的实页，右侧为原型。两边使用 1440 × 1160 视口，各自保留本来的项目数据。红卡对比中原型停在④，实页为暂停的写作失败。所有实拍均检查主滚动区无横向溢出。

Web 只读查看六个关口、暂停、终稿和失败副本。运行中用客户端用例覆盖，未启动真实运行。两次折叠后均等待下一轮轮询确认仍收起。浏览器未提交留空、重试、重跑、继续或登记，未操作权限弹窗。未调用真实模型，未更改通道或密钥配置，未跑总套件或全流程。

已有项目路径及文件内容 SHA-256 汇总 [改前](../../tests/fixtures/f12/before.sha) 与 [结束](../../tests/fixtures/f12/after-existing.sha) 一致。包含新副本的汇总 [造错后](../../tests/fixtures/f12/with-failure.sha) 与 [浏览器核验后](../../tests/fixtures/f12/after.sha) 也一致。未使用受限目录或改动真实数据。[测试与证据均在本地忽略范围](../../tests/fixtures/f12/ignored.log)，无 Git 提交。
