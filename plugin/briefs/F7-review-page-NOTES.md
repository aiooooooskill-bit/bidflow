# F7 · ⑤ 审查页

2026-12-19，按用户给出的 F6b 已审核通过前提执行。已完成，等待审核。未提交 Git。

[原型与实页并排](../../tests/fixtures/f7/web/25-原型与实页并排.png) · [审查整页](../../tests/fixtures/f7/web/24-审查整页.png) · [未处理确认](../../tests/fixtures/f7/web/20-未处理确认.png) · [本地证据目录](../../tests/fixtures/f7/)

审核可在专用 DSH Web 的 `F7·分组处理·1492181` 打开 ⑤。该副本暂停在关口，含 16 条要求，满足 2 条、不满足 8 条、待人工核对 2 条、待投标人提供 2 条、线下办理 2 条。不满足的 8 条分为 7 组。摘要沿用总数减满足数的口径，所以“还有 14 条要处理”包含后三类，归组数只计页面显示的组。归组未完成或失败时省略组数。

**验证边界**　两次关口均真实提交，跳转后保持暂停。未调用模型，未执行实际回写、复审和后续合册。专用资料库没有可选业绩，测试人员没有证件。浏览器验证了选择和重选弹窗、空态、人员名单和停用提示。有效业绩、人员证件的已补摘要与重选、撤销按钮由客户端固定数据验证，未在网页保存这两类有效补件。上传路径使用已确认的测试证件，未上传新文件或启动识别。

## 实现与保留对照

依据[任务书](F7-review-page.md)和[交互原型](../design/v3-interactive/index.html)的 `g5`、`groups`、`skipR`、`exportReview`。④ 的可选审查及默认跳过逻辑未改。后端未改，未新增字段或依赖。

| 改前 | 改后与核对结果 |
| --- | --- |
| 自带关口标题、说明、跳过、提交和导出 | [ReviewPage](../preview/src/DeliveryPages.jsx#L236) 复用 [GateBar](../preview/src/GateBar.jsx)，摘要下单列待人工核对。跳过为次按钮，提交为主按钮。导出审查表移到关口的 ⋯，长列表页脚仍可跳过或提交。 |
| 还没到 ⑤、跳过和审查进度 | 未到显示可选说明和去补填。跳过显示重跑指引。④ 直接跳过没有审查结果，在 ⑤ 跳过后已有卡片仍可查看和导出。保留 [ReviewProgress](../preview/src/DeliveryPages.jsx#L160) 的计数、进度条和暂停提示。网页实点项目 ⋯ 的“从某一步重跑…”并选中“逐条审查”，随后取消。 |
| 未处理确认、等待归组、归组失败 | 仍根据接口的 `unhandled` 顺序显示前五组和总数。取消不提交，确认时未处理组按原规则留空并批注。等待和失败时禁止提交，失败显示条目与重试提示，可直接跳过。 |
| 关口提交后恢复暂停项目，跳过进入合册页 | 按原型，关口成功后跳过进入 ⑥，提交进入进度页。跳转放在原有的恢复请求前，恢复条件保持不变。未修改调度、归组和回写。 |
| 投标人资料、来源警告、重新选择补件 | ⑤ 和 ⑥ 共用 [DeliveryReminders](../preview/src/DeliveryPages.jsx#L369)，沿用 F4 的浅色横条、折叠明细、查看依据和位置、重选条件与操作。投标人链接改成“查看项目设置 ›”，原 [bidder 路由](../preview/src/client-main.js#L2214) 已指向 ProjectSettings。⑥ 的提醒内容与样式保持原样。 |
| 不满足表格、选中行和右侧详情 | 移除 GroupRows 和 ReviewDetail，改为每组独立的 [ReviewCard](../preview/src/DeliveryPages.jsx#L175)。左边显示类型、条数、章号，多卷时标卷号。取前两条不同的要求摘要，保留归组说明。展开可看编号、摘要、原因和原文定位。组内超过 6 条继续分批。 |
| 五种处理方式和对应说明 | 右边保留下拉和处理后果。前三种分别打开证件选择、CasesDialog、PeopleDialog，沿用上传、附发票和人员证件逻辑。AI 回写与留空并批注只登记决定。只有原件的组不提供 AI 回写。保留已补、所选业绩与人员摘要、继续上传、重新选择、撤销、过期及暂停提示。 |
| 超过 12 组分批和 locate | 首屏 12 组。提醒定位能展示尚未加载的目标、滚动到卡片并高亮。继续展开保留已显示的组。 |
| 待人工核对、待提供、线下办理、满足 | 暖色人工核对排在第一块。待提供有“去 ④ 补填 ›”。线下逐项勾选与导出递交清单保留。原接口仅返回非满足明细，原页无单独满足列表。满足数和全量审查表保留。 |

样式仅改 [delivery.css](../preview/src/delivery.css)，清除旧审查表格与详情专用规则。卡片区最大宽度 1000px，内边距 16px × 20px，两栏间距 20px，处理栏基准宽度 240px。窄时上下排列。沿用 `--bf-*` 颜色。说明文案与旧键清理见 [delivery-locale.js](../preview/src/delivery-locale.js)。已重建 [client.js](../bidflow/client.js)。

## 定向测试

仓库根目录执行，现有用例均直接修改原文件。宿主文件中没有单独名为 review-unhandled 的用例，已在“⑤⑥与分册”核对原件限制、未处理组、处置与撤销，另单跑本地确认框文件。该文件沿用的旧关口号 ⑥ 已改为 ⑤。宿主测试使用原有固定答卷。

```sh
export TMPDIR="$PWD/tests/fixtures/f7/tmp" PYTHONDONTWRITEBYTECODE=1
npm --prefix plugin/preview run build
node --test --test-name-pattern='⑤⑥分册静态渲染' plugin/bidflow/test/client.test.mjs
node --test --test-name-pattern='⑤⑥与分册|review-unhandled' plugin/bidflow/test/host.test.mjs
node --test --test-name-pattern='⑤' tests/review-unhandled.test.mjs
```

| 最终输出 | 结果 |
| --- | --- |
| [客户端构建](../../tests/fixtures/f7/build.log) | 已生成插件客户端（13,892,444 字节）。 |
| [⑤⑥分册静态渲染](../../tests/fixtures/f7/client.log) | 1 通过，0 失败，3661.33 ms |
| [⑤⑥与分册 RPC](../../tests/fixtures/f7/host.log) | 1 通过，0 失败，15086.94 ms |
| [确认框顶栏、页脚、无缺件及跳过](../../tests/fixtures/f7/unhandled.log) | 3 通过，0 失败，文件合计 188.33 ms |

未跑 Python 测试、suites.sh 或全流程。没有修改实例模型通道或密钥，没有操作权限弹窗。测试、脚本与截图均留在本地忽略路径。

## 专用 DSH Web

核实 npm 父进程、DSH 命令行、工作目录、DSH_HOME、五个数据目录和默认端口后，停止原 PID 17444，在仓库根目录运行 `./tests/dsh-web.command`。样式与文案调整后再次核实并重启，PID 24549 → 27548。仅使用 127.0.0.1:3080。[进程记录](../../tests/fixtures/f7/instance.log)

[准备脚本](../../tests/fixtures/f7/prepare.mjs) 从专用实例 `F2·先做审查` 生成[四份独立副本](../../tests/fixtures/f7/copies.json)，只在新副本固定步骤、台账、归组和处置。为适配当前流程，测试状态含已完成的 focus 步骤。重选场景读用 F4 测试主体与已选证件。没有修改已有项目。浏览器使用 [本地核对脚本](../../tests/fixtures/f7/web.mjs) 打开真实插件，原型文件仅用于截图。多状态连续打开时浏览器曾关闭，拆成每次两个状态复测，均通过。

| 页面核对 | 网页证据 |
| --- | --- |
| [主副本操作记录](../../tests/fixtures/f7/web-main.log) | [关口](../../tests/fixtures/f7/web/01-关口和卡片.png) · [导出菜单](../../tests/fixtures/f7/web/02-导出菜单.png) · [展开提醒](../../tests/fixtures/f7/web/03-投标人与来源提醒.png) · [过期和暂停](../../tests/fixtures/f7/web/04-定位过期和暂停.png) |
| 展开 2 条并点击位置 1，定位到原文第 9 页 U0048 | [组内条目](../../tests/fixtures/f7/web/05-展开要求.png) · [原文高亮](../../tests/fixtures/f7/web/06-原文位置.png) |
| 选择已确认资质后撤销。登记 AI、留空、切换处置并撤销 | [证件](../../tests/fixtures/f7/web/07-选择证件.png) · [业绩](../../tests/fixtures/f7/web/08-选择业绩.png) · [人员](../../tests/fixtures/f7/web/09-选择人员.png) · [已处理](../../tests/fixtures/f7/web/10-五种方式与已处理.png) |
| 导出审查表 38,895 字节。线下勾选等回显后，导出递交清单 265 字节，含 `[x] R013` | [待提供与线下](../../tests/fixtures/f7/web/11-待提供与线下.png) |
| 未到、已跳过、重跑入口 | [去补填](../../tests/fixtures/f7/web/12-未到审查.png) · [跳过说明](../../tests/fixtures/f7/web/13-已跳过.png) · [重跑选择](../../tests/fixtures/f7/web/14-重跑菜单逐条审查.png) |
| 进行中、归组和回到补件 | [进度 1/2](../../tests/fixtures/f7/web/15-进行中.png) · [等待](../../tests/fixtures/f7/web/16-等待归组.png) · [失败](../../tests/fixtures/f7/web/17-归组失败.png) · [回到⑤](../../tests/fixtures/f7/web/18-回到补件.png) |
| [14 组测试](../../tests/fixtures/f7/web-many.log)，从 12 组定位第 13 组，再展开第 14 组 | [跨批定位](../../tests/fixtures/f7/web/19-跨批定位.png) |
| [跳过副本](../../tests/fixtures/f7/web-skip.log)，仅一次 gate(5, skip=true)，状态 skipped | [跳到 ⑥](../../tests/fixtures/f7/web/21-跳过到终稿.png) |
| [提交副本](../../tests/fixtures/f7/web-submit.log)，取消后无请求，再确认只提交一次 gate(5, skip=false)，状态 confirmed。R001、R003、R004、R008 均已记为留空并批注 | [确认框](../../tests/fixtures/f7/web/20-未处理确认.png) · [跳到进度](../../tests/fixtures/f7/web/22-提交到进度.png) |
| [样式比较](../../tests/fixtures/f7/web-compare.log)，两侧截图按关口上缘对齐。实页多出提醒、待人工核对、展开与补件结果。580px 宽度验证无卡片横向溢出 | [原型](../../tests/fixtures/f7/web/23-原型g5.png) · [整页](../../tests/fixtures/f7/web/24-审查整页.png) · [并排](../../tests/fixtures/f7/web/25-原型与实页并排.png) · [窄屏](../../tests/fixtures/f7/web/26-窄屏卡片.png) |
| [暂停材料重选](../../tests/fixtures/f7/web-reselect.log)，另一个测试主体有两名成员，均无证件 | [业绩重选](../../tests/fixtures/f7/web/27-业绩重选.png) · [人员重选](../../tests/fixtures/f7/web/28-人员重选.png) |

两份提交副本均在关口成功后拦住浏览器的 `resume` 请求，未转发至宿主。运行 `node tests/fixtures/f7/check.mjs` [复核落盘结果](../../tests/fixtures/f7/check.log)，四份副本均为 paused，rewrite、rereview、assemble 均为 waiting。源 F2 副本与专用实例 library、wiki、eval 的合并内容哈希前后一致。
