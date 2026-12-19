# S1-fix3b　⑦确认前回到⑥处理补件

2026-12-16 · [任务书](S1-fix3b-review-anytime.md) · [上轮记录](S1-fix3-NOTES.md) · [本地证据目录](../../tests/fixtures/s1/fix3b/)

**桌面验证第 3～8 步已通过。** 解锁后从“冒烟·无⑥”的⑦续跑，两次都能回到⑥处理补件。换证后重新合册，身份证仍排在职业资格证书前。[最新草稿](../../projects/冒烟·无⑥/out/docx/响应文件草稿.docx)保留在⑦待确认。续跑未改代码，未重做前序步骤。

## 代码改动

- [⑥和⑦的共用入口](../preview/src/DeliveryPages.jsx)改为“回到 ⑥ 处理补件”。项目在⑦待确认、有审查归组、未归档且没有步骤在运行时显示。是否将⑥设为人工关口、是否有暂停补件均不影响入口。暂停提示与查看位置保留原文。见[界面文案](../preview/src/delivery-locale.js)。
- [两页的数据](../../bid/delivery.py)都提供原归组是否非空的标记。复审后即使已无不满足条目，仍可回到原分组。整体跳过审查、没有归组文件或归组为空时不显示。
- 实查发现此前只有人工确认⑥才调用批量留空，自动通过会写空的处理记录，因而无法撤销。现在[归组完成时](../../bid/review.py)对未设⑥关口的项目按现有未处理判定初始化“留空并批注”，保留模型建议的原处理方式供撤销后使用。自动决定不写入人工修改样本。
- 沿用 fix3 的 `--reselect` 和 `review_reselect`。Host 与引擎原有校验只要求从⑦向回写重跑，未要求存在暂停补件，无须修改。未改关口配置、证件顺序、岗位短名、新建页或 wiki。无新增依赖或配置项。

## 测试结果与旧断言

| 执行内容 | 结果 | 证据 |
| --- | --- | --- |
| 根目录 `.venv/bin/python -m unittest discover -s tests` | 155/155，62.611 秒 | [python.log](../../tests/fixtures/s1/fix3b/python.log) |
| `plugin/bidflow` 下 `node --test test/host.test.mjs test/client.test.mjs` | 55/55，66.332 秒 | [node.log](../../tests/fixtures/s1/fix3b/node.log) |
| 根目录 `node --test tests/s1fix1-host.test.mjs tests/review-unhandled.test.mjs tests/s1fix3-host.test.mjs` | 5/5，3.288 秒 | [extra.log](../../tests/fixtures/s1/fix3b/extra.log) |
| `plugin/preview` 下 `npm run build` | 成功，13,855,764 字节。已核对链接安装处的客户端 | [build.log](../../tests/fixtures/s1/fix3b/build.log) |
| 另跑 `node tests/s1fix3-ui.mjs` | 构建后的客户端在本地 Chrome 验证两页入口与显示条件，保留证件顺序和岗位悬停检查 | [ui.log](../../tests/fixtures/s1/fix3b/ui.log)、[无暂停](../../tests/fixtures/s1/fix3b/assemble-clean.png)、[有暂停](../../tests/fixtures/s1/fix3b/assemble-paused.png) |

新增 [2 项 Python 用例](../../tests/test_s1fix3b.py)已计入全套。在临时项目设 `[5,7]`，走完自动留空、合册、返回⑥、撤销两组留空、勾选身份证和职业证书、附业绩发票、回写、复审及再次合册。检查批注、插图顺序、水印、归组保留和关口不变，另测整体跳过及空分组。见[专项日志](../../tests/fixtures/s1/fix3b/target.log)。

旧断言变更均在 [s1fix3-ui.mjs](../../tests/s1fix3-ui.mjs)。Python 和其他 Node 测试的旧断言未改。

1. ⑦和审查页按“回到 ⑥ 处理补件”查找并点击按钮，替换旧文案“回到⑥重新选择补件 ›”。
2. 旧测试在有暂停时各点一次，期望两次回写重选。现在以 `[5,7]` 分别测有、无暂停，两页共四次调用，逐次核对目标仍为 `rewrite` 且一次性标记为真。新增已确认、非⑦、已归档、运行中、无归组时隐藏的断言。

## 桌面验证

直接操作 DSH 桌面端 bidflow。下表 d 编号对应[截图目录](../../tests/fixtures/s1/fix3b/)，[操作日志](../../tests/fixtures/s1/fix3b/desktop.log)用 UTC 记录，正文均为上海时间。组件测试的 PNG 与桌面 JPG 分开保存。

| 检查点 | 预期 | 实际 | 证据 |
| --- | --- | --- | --- |
| 1 重启和新建 | 新建“冒烟·无⑥”，主体甲，关口仅⑤⑦，数据集不用 | 正常退出后主进程 25121 → 36740。夹具与“冒烟·模拟”源文件逐字节相同，读取 1,073 段、31 章。选冒烟甲，取消①②③⑥，④原本未选。取消启动后自动打开总控会话。评测集已是“不用”，查看后取消，未保存其他项目设置 | d01～d12、[文件摘要](../../tests/fixtures/s1/fix3b/inputs.sha256)、[关口](../../tests/fixtures/s1/fix3b/d07-gates.jpg)、[用途](../../tests/fixtures/s1/fix3b/d11-dataset.jpg)、[初始元数据](../../tests/fixtures/s1/fix3b/meta-start.json) |
| 2a 自动推进到⑤ | ①至④均自动通过 | 到达⑤。生成台账 595 条，⑤显示 361 个字段、408 处。V1C08 逐段检查两次重问后仍未通过问题类型、建议动作和段号的格式校验，系统记录一次放弃并自行继续。未手工重试 | d13～d20、[到达⑤](../../tests/fixtures/s1/fix3b/d19-five.jpg)、[项目事件](../../tests/fixtures/s1/fix3b/events.jsonl) |
| 2b 直接确认⑤并审查 | 不填人员或表格，⑥自动通过 | 关闭同步入库，直接点“保存并审查（可选）”。完成 23 项逐条审查，首轮 371 条里 41 条不满足，归为 18 组。14 组自动留空，包括人员 R164、业绩 R051，均在 V1C06。其余为 3 组 AI 回写和 1 组原建议留空 | d21～d23、[审查开始](../../tests/fixtures/s1/fix3b/d23-reviewing.jpg)、[原分组](../../tests/fixtures/s1/fix3b/groups-before.json)、[自动处理记录](../../tests/fixtures/s1/fix3b/auto-actions.json) |
| 2c 首轮合册 | ⑥自动通过并到达⑦ | 项目记录显示 4 章回写、4 章复审和合册完成，关口只记录⑤已确认。首轮草稿有 17 条“留空并批注”，其中有 R164 和 R051。锁屏期间只读核对，解锁后在 d24 确认⑥自动通过、⑦待确认 | [草稿核对](../../tests/fixtures/s1/fix3b/first-draft.log)、[首轮草稿](../../projects/冒烟·无⑥/out/_history/20261216-091401-bclqrzps/out/docx/响应文件草稿.docx) |
| 3 返回⑥ | 无暂停也能返回，原分组和留空可撤销 | ⑦无暂停，显示“回到 ⑥ 处理补件”。点击后弹窗固定为“不满足回写”。确认后当前关口变为⑥，点⑥审查页签查看 18 组。R164、R051 均为“留空并批注”，旁有“撤销” | d24～d32、[无暂停入口](../../tests/fixtures/s1/fix3b/d25-entry.jpg)、[重跑](../../tests/fixtures/s1/fix3b/d26-rewrite.jpg)、[两组留空](../../tests/fixtures/s1/fix3b/d32-auto-blank.jpg) |
| 4 人员组及岗位 | 撤销 R164 留空，勾选甲一 P1、P4，核对未分配岗位状态 | “随人员一起补”初始 0/2。⑤未分配岗位，冒烟甲一姓名后直接显示已选数，无岗位标签及可悬停的岗位全文。先勾职业资格证书再勾身份证，摘要仍为“身份证、职业资格证书（模拟）” | d33～d36、[未分配岗位](../../tests/fixtures/s1/fix3b/d34-unassigned.jpg)、[两证](../../tests/fixtures/s1/fix3b/d35-two-docs.jpg)、[摘要](../../tests/fixtures/s1/fix3b/d36-person-saved.jpg) |
| 5 业绩与回写 | 撤销 R051 留空，选 C12、附票并确认⑥ | C12“演示商机分析数据服务（模拟）”未选时附票未勾且禁用。选中后勾选“同时附发票（1 张）”。仅改 R051、R164。提交⑥后 4 章回写、4 章复审并合册，回到⑦ | d37～d45、[附票选择](../../tests/fixtures/s1/fix3b/d39-c12-invoice.jpg)、[两组已补](../../tests/fixtures/s1/fix3b/d40-both-saved.jpg)、[⑦草稿](../../tests/fixtures/s1/fix3b/d45-draft.jpg) |
| 6 补件后 Word | P1 在 P4 前，发票在证明页后，统一水印时间，模块图片不变 | V1C06 两证和发票的位置正确。11 处受保护图片的水印均为 09:17，50 处模块图逐字节一致。R051、R164 的原留空批注均消失 | [段落和图片关系](../../tests/fixtures/s1/fix3b/word-locations.log)、[逐册核验](../../tests/fixtures/s1/fix3b/word-books.log) |
| 7a 换证与暂停 | 重传 P1 后旧引用暂停 | 在冒烟甲的人员页替换冒烟甲一“身份证（正反面）”，原模拟 P1 识别后自动确认。回到本项目，⑦新增一处暂停，提示“所选证件已删除或更换”。同一入口再次返回⑥，查看位置定位至 R164 | d46～d56、[原模拟 P1](../../tests/fixtures/s1/fix3b/d48-original-p1.jpg)、[识别完成](../../tests/fixtures/s1/fix3b/d51-p1-ready.jpg)、[暂停与入口](../../tests/fixtures/s1/fix3b/d52-seven-paused.jpg)、[定位](../../tests/fixtures/s1/fix3b/d56-locate.jpg) |
| 7b 重选及再次合册 | 新 P1 手动勾选，仍在 P4 前 | 新 P1 未勾，P4 仍勾。勾选 P1 保存后暂停消失，C12 仍附票。再次确认⑥，4 章回写与复审后返回⑦。新 P1 仍居首位，⑦无暂停且入口仍在 | d57～d64、[重选前](../../tests/fixtures/s1/fix3b/d57-p1-off.jpg)、[已勾选](../../tests/fixtures/s1/fix3b/d58-p1-on.jpg)、[恢复](../../tests/fixtures/s1/fix3b/d59-restored.jpg)、[最终界面](../../tests/fixtures/s1/fix3b/d64-renewed-draft.jpg) |
| 8 收尾 | 仅新项目与冒烟甲一的 P1 变化 | 清单核验通过，保留项目和两次自动归档，更新 S1 模拟清单 | [续跑比对](../../tests/fixtures/s1/fix3b/resume-check.log)、[四目录比对](#四目录比对) |

01:02 [Mac 锁屏](../../tests/fixtures/s1/fix3b/lock.log)中断桌面操作。09:13 解锁后从 d24 续编。第二次重跑时，桌面工具首次按控件点击报告按钮在屏幕外。核实弹窗仍在后点击可见按钮，运行记录中两次返回各触发一次重跑。全程未点击或批准权限弹窗，未确认终稿。项目操作和换证均在 DSH 界面完成。

### 两次补件草稿核对

解析整册 DOCX 图片关系和相邻段落，并逐册核对商务、技术和电子合一版。每轮整册共 61 处图片、58 个不同媒体文件，没有未引用媒体。下表只计整册。V1C06 原件章末依次为身份证、职业资格证书、C12 双方全称页、金额页、签署盖章页、发票。两组都只指向这一章，发票出现 1 次。两次草稿均剩余 15 条留空批注，原稿为 17 条。

| 草稿 | 从 0 计的段落号，依次为 P1、P4、三张证明页、I1 | 同次合册统一水印 | 受保护图变化像素数范围 | 模块原图字节 |
| --- | --- | --- | ---: | --- |
| [补件后](../../tests/fixtures/s1/fix3b/word-docx/响应文件草稿.docx) | [154、156、159、161、163、165](../../tests/fixtures/s1/fix3b/word-locations.log) | [11/11，2026-12-16 09:17](../../tests/fixtures/s1/fix3b/word.log) | 59,286～108,005 | [50/50 一致](../../tests/fixtures/s1/fix3b/word-books.log) |
| [换证后](../../tests/fixtures/s1/fix3b/renewed-docx/响应文件草稿.docx) | [146、148、151、153、155、157](../../tests/fixtures/s1/fix3b/renewed-locations.log) | [11/11，2026-12-16 09:21](../../tests/fixtures/s1/fix3b/renewed.log) | 59,834～108,842 | [50/50 一致](../../tests/fixtures/s1/fix3b/renewed-books.log) |

[换证前](../../tests/fixtures/s1/fix3b/word-actions.json)与[换证后](../../tests/fixtures/s1/fix3b/renewed-actions.json)仅 R164 的首个文件名变化。P1 使用原模拟图片，字节相同，文件名和识别版本更新，P4 记录不变。文件身份按处理记录核对，图片次序按 Word 关系核对。此次没有更改证面内容。原项目“冒烟·模拟”的文件未变，仍引用旧 P1，后续打开时可能提示暂停。本次未在旧项目重新选择。见 [P1 核对](../../tests/fixtures/s1/fix3b/p1-check.log)。

## 项目耗时与模型调用

[本地模型设置](../../tests/fixtures/s1/fix3b/route.log)为 qwen 的 `ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF:IQ3_XXS`。已采到 [DSH Host 36759 连接 127.0.0.1:8000](../../tests/fixtures/s1/fix3b/local-connection.log)。按[项目事件](../../tests/fixtures/s1/fix3b/events.jsonl)的领取与交卷计业务调用，含重问，排除预热及总控会话。底层 HTTP 请求次数不由交卷数推断。见[分步统计](../../tests/fixtures/s1/fix3b/timing.log)。

| 区间 | 上海时间 | 用时（秒） | 答卷 | 触发重问 |
| --- | --- | ---: | ---: | ---: |
| 创建至⑤ | 00:39:27.181～00:58:26.700 | 1,139.52 | 204 | 4 |
| 确认⑤至首轮合册 | 00:58:51.600～01:03:34.200 | 282.60 | 32 | 0 |
| 第一次确认⑥至补件合册 | 09:15:42.200～09:17:25.800 | 103.60 | 8 | 0 |
| 第二次确认⑥至换证合册 | 09:20:41.500～09:21:32.700 | 51.20 | 8 | 0 |
| 合计运行 | 三次合册程序共 13.4 秒 | 1,576.92 | 252 | 4 |

从创建到首轮合册共 24 分 7.02 秒，含⑤人工核对 24.90 秒。续跑新增 16 份答卷，项目累计 252 次领取与 252 份答卷对应。累计运行 26 分 16.92 秒，不计锁屏和人工操作。另按[识别流程](../bidflow/host/recognition.js)和 P1 单页、零重问推算，重传用 1 次转写、1 次抽取，单列于项目答卷之外。4 次重问中，分章写作 1 次、逐段检查 3 次。V1C08 的最后一次逐段检查未通过，计入答卷数。

## 四目录比对

[初始清单](../../tests/fixtures/s1/fix3b/before.log)与[本地测试后清单](../../tests/fixtures/s1/fix3b/tests.log)一致。桌面阶段按相对路径及 SHA-256 比较，目录数含根目录。见[桌面清单](../../tests/fixtures/s1/fix3b/desktop-inventory.log)、[路径核对](../../tests/fixtures/s1/fix3b/verify.log)。

| 目录 | 文件数前 → 后 | 目录数前 → 后 | 变化 |
| --- | ---: | ---: | --- |
| projects | 4,876 → 5,468 | 457 → 533 | [仅新增冒烟·无⑥](../../tests/fixtures/s1/fix3b/diff-projects.json)，592 个文件、76 个目录。冒烟·模拟及其他旧项目未变 |
| library | 375 → 375 | 40 → 40 | [仅冒烟甲一](../../tests/fixtures/s1/fix3b/diff-library.json)，P1 原件及全文各替换一次，新增 2、删除 2，更新人员.md |
| wiki | 42 → 42 | 10 → 10 | 清单一致 |
| eval | 21 → 21 | 4 → 4 | 清单一致 |

续跑前清单单独保存在 [pre-resume](../../tests/fixtures/s1/fix3b/pre-resume/)。d01～d23 摘要未变，新增 d24～d64 共 41 张。[64 张桌面截图](../../tests/fixtures/s1/fix3b/screens.json)均可解码。[产品代码和构建文件](../../tests/fixtures/s1/fix3b/desktop-code.log)在桌面阶段未改。已更新 [S1 模拟清单](S1-NOTES.md#模拟数据清单更新与清理)和 [fix3 桌面验证](S1-fix3-NOTES.md#桌面验证)。测试和证据保留本地，未提交 Git。
