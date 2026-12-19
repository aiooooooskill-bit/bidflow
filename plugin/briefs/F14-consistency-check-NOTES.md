# F14 进度与企业资料库的一致性复核

按 [F14 任务书](F14-consistency-check.md) 和 [F11 共用组件记录](F11-visual-pass-NOTES.md) 复核。十项中 **5 项一致，2 项保留，3 项要改**。只处理进度流程的完成状态字色、资料库删除确认按钮和核对页的出处按钮。

## A　逐项对照

表中结论按改前判定。图左为 F11 改后基准，中间或右侧为 F12、F13，需修改的项另附改后列。宽屏取 1440 × 1160，DSH 宿主栏占 280px。并排图按原像素裁取同类区域，完整截图见下方来源。

| 项目与并排图 | F11 基准 | F12 进度与 F13 资料库 | 结论与依据 |
| --- | --- | --- | --- |
| [01 页头](../../tests/fixtures/f14/web/01-header.png) | 首页右上为 34px 主按钮。项目设置和补填沿用 22px、600 的项目标题和 13px 次色说明。 | 进度沿用项目头，当前操作靠关口卡右侧。资料库标题同为 22px、600，副标题 13px，方案导入靠右，资质和财务上传靠对应栏目右侧。 | **一致**。全局和栏目主按钮均高 34px。 |
| [02 页签与分段](../../tests/fixtures/f14/web/02-tabs.png) | 项目页签单行，选中项 13px、500，底线 2px。首页按筛选项显示数量。 | 进度八个入口与资料库七个页签共用 `bf-flow`，实测均高 42.8px。项目用勾或圆点表示步骤，资料数量跟随名称。分组选中用浅底。 | **一致**。计数与各自标签同行，未增加徽标。 |
| [03 卡片](../../tests/fixtures/f14/web/03-cards.png) | 首页待办及①关注用暖底，未提及用浅底。普通卡圆角 12px、0.5px 细线，暖卡描边 1px。 | 进度关口内距 16 × 20px，侧卡和方案侧卡均为 14 × 18px。资料库主体提示用暖色，原件区用浅底。进度主卡标题 18px、600，关口页摘要 13px、400。 | **不一致，但有理由保留**。进度首卡承担当前行动标题，关口页用摘要给下方工作区留空间。完成卡浅绿、故障卡浅红并去掉阴影边线，便于区分结束和失败。 |
| [04 表格](../../tests/fixtures/f14/web/04-tables.png) | ②目录、④补填和⑥终稿表头 12px、400，正文随内容增高，次要文字弱化。 | 故障子任务和方案列表表头高 36.19px，普通单行高 43.80px，正文内距 11 × 14px，次级文字 12px，空态 13px 次色。方案末列左右 8px。 | **一致**。沿用 F13-fix1 的 40% / 12% / 10% / 38%，空值说明与编辑同排。多行和含控件的行按内容增高。 |
| [05 状态同义同色](../../tests/fixtures/f14/web/05-status.png) | ①正常、⑥已勾为绿，关注和等你处理为暖色，未通过为红。 | 资料库待确认暖、已确认绿、识别中蓝、过期及识别失败红。进度完成圆点为绿，右端“已确认”“自动通过”却沿用待进行的灰色。 | **不一致，要改**。仅完成类状态字改绿。待处理仍暖，待进行、跳过和暂停仍中性。 |
| [06 按钮层级](../../tests/fixtures/f14/web/06-buttons.png) | 首页及关口主按钮深底，次按钮白底，弱按钮透明。②章菜单的删除项和确认框的删除按钮均为红字。 | 进度的主次动作高 34px，故障卡重试、重跑高 28px。资料库删除入口是红字，确认删除却用黑底主按钮，和保存相同。 | **不一致，要改**。仅删除确认改用危险按钮。取消、普通确认和紧凑操作不变。 |
| [07 链接与出处](../../tests/fixtures/f14/web/07-locations.png) | ①、⑤、⑥的“位置”按钮用无框蓝色文字，悬停加下划线。 | 进度查看原文、资料库档案及代表的页码用蓝色链接。进入核对后，同类“第 N 页”显示为黑字白底的 28px 按钮，与翻页操作相似。 | **不一致，要改**。有出处时用 `bf-location-link`。保留无依据时的禁用提示、原件翻页按钮、选中行和摘句。 |
| [08 对话框](../../tests/fixtures/f14/web/08-dialogs.png) | ②改名框宽 520px，内距 20px，圆角 14px，标题 16px、600。 | 上传、导入、删除框同宽居中，底部操作靠右，间距 8px，先取消后确认。 | **一致**。高度随字段和提示变化。删除按钮配色归入第 06 项。 |
| [09 间距](../../tests/fixtures/f14/web/09-spacing.png) | 项目页签至首块 20px，②关口至下一块 16px。 | 进度页签至首卡 20px，栏间 20px，栏内卡间 16px。资料库标题、页签、主体条和正文相隔 16px，核对区两栏间隔 20px。 | **不一致，但有理由保留**。资料库在栏目正文前还要容纳主体条，16px 与库内相邻区块一致。核对字段和右侧原件各自成栏，20px 便于沿行对照。 |
| [10 窄屏](../../tests/fixtures/f14/web/10-narrow.png) | ①、⑤在 700px 下标题与操作分行，页签保持单行，正文两侧各 16px。 | 进度侧卡下移，方案分组换行且侧卡移到表后，人员名单和编辑区上下排。三页主滚动区均为 700 / 700px，页签高 42.8px。 | **一致**。未见整页横向溢出，宽表保留局部滚动。 |

## B　只改第 05、06、07 项

| 位置 | 具体修改 | 结果 |
| --- | --- | --- |
| [ProgressFlow](../preview/src/client-main.js#L1094) | 复用原有 `done` 判断，将 `confirmed` 和 `automatic` 的状态文字设为 `bf-green`。 | [关口④](../../tests/fixtures/f14/web/after/progress-fill.png)、[暂停](../../tests/fixtures/f14/web/after/progress-paused.png)、[完成](../../tests/fixtures/f14/web/after/progress-done.png)、[故障](../../tests/fixtures/f14/web/after/progress-error.png)的像素变化只在流程卡右端。实拍“已确认”从灰色变为绿色，“自动通过”通过同一完成分支和现有用例核对。 |
| [资料库删除分支](../preview/src/LibraryPages.js#L346) 和 [LibraryDialog](../preview/src/LibraryUI.js#L54) | 共用弹框原先把提交按钮固定为主按钮，调用方不能单独指定危险色。只在删除分支传 `danger`，按[目录删除确认](../preview/src/OutlinePage.js#L404)选用 `bf-danger`。 | [模块](../../tests/fixtures/f14/web/after/module-delete.png)、[人员](../../tests/fixtures/f14/web/after/person-delete.png)、[授权代表](../../tests/fixtures/f14/web/after/agent-delete.png)的确认按钮与[②删除章节](../../tests/fixtures/f14/web/before/outline-delete.png)均为白底红字、34px 高。每张变化都只在按钮范围内。业绩删除也走此分支。 |
| [ReviewEditor 的 cite](../preview/src/LibraryReview.jsx#L263) | 在字段和业绩证明页共用的页码按钮上按有无依据选择现有样式。有页码时使用[共用出处规则](../preview/src/client-main.js#L577)，无依据仍用禁用的紧凑按钮。 | [资质](../../tests/fixtures/f14/web/after/docs-review.png)和授权代表的[第 1 页](../../tests/fixtures/f14/web/after/review-1.png)、[第 2 页](../../tests/fixtures/f14/web/after/review-2.png)复拍通过。可用页码从 12px 带框按钮变为 13px 蓝色文字，实测与⑥出处同色。按钮类型、禁用条件、定位、返回目标均未变。 |

**共用范围**　只有 `LibraryDialog` 新增了选择危险样式的参数。只有企业资料库四类删除确认传入该参数。未传入时仍使用 `bf-primary`。复拍了同样使用该弹框的项目页，逐项核对默认样式。[四组弹框并排](../../tests/fixtures/f14/web/shared.png) · [调用点检索](../../tests/fixtures/f14/refs-final.log)

| 基准页复拍 | 核对的共用弹框 | 结果 |
| --- | --- | --- |
| [③资料](../../tests/fixtures/f14/web/after/base-pick.png) | [上传到资料库](../../tests/fixtures/f14/web/after/pick-upload.png) | 未选文件，下一步仍禁用。 |
| [④补填](../../tests/fixtures/f14/web/after/base-fill.png) | [改选原件和页码](../../tests/fixtures/f14/web/after/fill-change.png) | 未指定原件，提交仍禁用。 |
| [⑤审查](../../tests/fixtures/f14/web/after/base-review.png) | [未处理确认](../../tests/fixtures/f14/web/after/review-confirm.png) | 核实有 4 组未处理才打开，取消在左，仍然提交在右。 |
| [⑥终稿](../../tests/fixtures/f14/web/after/base-doc.png) | [未勾选确认](../../tests/fixtures/f14/web/after/final-confirm.png) | 核实有未勾选的手动项才打开，回去勾在左，仍然确认在右。 |

以上均只打开查看并取消。其他调用方没有传入危险样式，未更改知识页、一同成长或其样式。未调整资料库栏目、字段、文案、交互、请求或确认逻辑。

**删除清单**　移除流程完成状态对灰色字的沿用、删除确认强制主按钮、有出处时固定用紧凑按钮这三处样式指定。检索进度和资料库相关选择器，[78 个类名](../../tests/fixtures/f14/usage.log)均有使用点，未发现可删除的闲置规则。未删 CSS 规则，未增加颜色、专用类、依赖或兼容层。[改前检索](../../tests/fixtures/f14/refs-before.log) · [改后检索](../../tests/fixtures/f14/refs-after.log) · [样式引用差异](../../tests/fixtures/f14/style.diff)

## 证据范围

- F11 用 [after 目录](../../tests/fixtures/f11/web/after/) 的 01、09、12、17、18、19、21、22、25，另取 04 空态、08 重跑及 700px 实拍。②删除确认在相同副本另行打开后取消。并排图来源和原图坐标见[裁切清单](../../tests/fixtures/f14/crops.json)。
- F12 用[关口④](../../tests/fixtures/f12/web/04-fill.png)、[暂停](../../tests/fixtures/f12/web/07-paused.png)、[完成](../../tests/fixtures/f12/web/08-done.png)、[故障](../../tests/fixtures/f12/web/09-error.png)、[故障详情](../../tests/fixtures/f12/web/09-error-details.png)及[窄屏](../../tests/fixtures/f12/web/04-fill-700.png)。前四张与窄屏的插件区域和本次改前复拍逐像素相同。[改后故障详情](../../tests/fixtures/f14/web/after/progress-details.png)保留红色故障卡、失败步骤和子任务表。
- **运行中没有实拍**。两轮首页均显示 0 个项目正在自动运行。未启动项目或模拟运行数据。核对[运行卡分支](../preview/src/client-main.js#L1089)、[蓝色状态点](../preview/src/client-main.js#L535)和[已有运行态用例](../bidflow/test/client.test.mjs#L2438)。关口等待和暂停各自保留，未用其截图替代运行态。
- F13 七个栏目取[公司档案](../../tests/fixtures/f13/web/after/06-profile.png)、[方案模块 fix1](../../tests/fixtures/f13/web/fix1-modules.png)、[资质证件](../../tests/fixtures/f13/web/after/08-docs.png)、[财务报表](../../tests/fixtures/f13/web/after/14-finance.png)、[人员](../../tests/fixtures/f13/web/after/18-person.png)、[业绩](../../tests/fixtures/f13/web/after/22-cases.png)、[授权代表](../../tests/fixtures/f13/web/after/30-agents.png)。方案列表以 fix1 为准。历史图与当前副本的计数有差异，未为对齐计数补造样本。
- [上传](../../tests/fixtures/f13/web/after/11-upload.png)、[覆盖导入](../../tests/fixtures/f13/web/after/02-import.png)、[花名册导入](../../tests/fixtures/f13/web/after/20-roster.png)沿用 F13 留存实拍。当前副本没有 F13 临时业绩，[业绩删除](../../tests/fixtures/f13/web/after/25-case-delete.png)、[业绩核对与高亮](../../tests/fixtures/f13/web/after/27-review-2.png)和[证明页](../../tests/fixtures/f13/web/after/28-proofs.png)只作改前参考。改后以相同删除分支和同一核对组件的现有记录验证。未上传、导入、删除、保存、重试、重跑或调用模型。

## 构建与验证

### 前端

先核对 [F13-fix1 校验值](../../tests/fixtures/f13/fix1-build.sha)，改动后重建 [client.js](../bidflow/client.js)。[构建输出](../../tests/fixtures/f14/build.log)为 13,874,151 字节，较改前增加 154 字节。[SHA-256](../../tests/fixtures/f14/build.sha) 校验通过。除指定的进度和资料库三条用例，③已由插件主页面用例覆盖，因共用弹框另加④原件改选所在页和⑤⑥确认所在页两条。原测试未改。[改前文件摘要](../../tests/fixtures/f14/source-before.sha) · [改后文件摘要](../../tests/fixtures/f14/source-after.sha)

```sh
d=tests/fixtures/f14
export TMPDIR="$PWD/$d/tmp" PYTHONDONTWRITEBYTECODE=1
npm --prefix plugin/preview run build
shasum -a 256 -c "$d/build.sha"
node --test --test-name-pattern='^(插件主页面渲染两套项目夹具副本的进度、原文、解读、目录、项目设置和资料|项目头原文 ▾、进度文件卡和文件页按单文件、多文件和分包打开原件|资料库只显示库内素材与关联，不显示项目选用、审查缺件或团队岗位|④补填、成品及逐章批注静态渲染使用上海银行夹具|⑤⑥分册静态渲染读取上海银行夹具，使用位置组件并保留报价空白)$' plugin/bidflow/test/client.test.mjs
```

[前端输出](../../tests/fixtures/f14/client.log)

```text
✔ 插件主页面渲染两套项目夹具副本的进度、原文、解读、目录、项目设置和资料 (4728.559833ms)
✔ 资料库只显示库内素材与关联，不显示项目选用、审查缺件或团队岗位 (563.518625ms)
✔ ④补填、成品及逐章批注静态渲染使用上海银行夹具 (2747.644916ms)
✔ ⑤⑥分册静态渲染读取上海银行夹具，使用位置组件并保留报价空白 (4006.989167ms)
✔ 项目头原文 ▾、进度文件卡和文件页按单文件、多文件和分包打开原件 (24.840542ms)
ℹ tests 5
ℹ suites 0
ℹ pass 5
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 12227.419209
```

未运行 Python 测试、Host 测试、总套件或全流程。上述 Node 用例内部按原实现调用本地 CLI 和 Python 夹具辅助代码，临时数据在本地测试目录，未写入 Web 副本。

### 专用 DSH Web

[进程记录](../../tests/fixtures/f14/instance.log)核对 npm 父进程、启动命令、工作目录、DSH_HOME 和五个测试目录。先复用 PID 65030。构建后用已有核实脚本将日志指向 F14，停止已核实的专用进程，端口释放后在仓库根目录执行 `./tests/dsh-web.command`。重启后 PID 80301，仍只监听 127.0.0.1:3080，保留运行。

```sh
d=tests/fixtures/f14
check_web=$(sed 's|^d=tests/fixtures/f10$|d=tests/fixtures/f14|' tests/fixtures/f10/instance.command)
zsh -c "$check_web" tests/fixtures/f10/instance.command
node "$d/web.mjs" before
node "$d/web.mjs" before reference
node "$d/web.mjs" before documents
# 代码修改和构建后重启。在另一终端继续核实并复拍。
zsh -c "$check_web" tests/fixtures/f10/instance.command restart
zsh -c "$check_web" tests/fixtures/f10/instance.command
node "$d/web.mjs" after progress
node "$d/web.mjs" after documents library
node "$d/web.mjs" after shared
node "$d/compare.mjs"
node "$d/verify.mjs"
```

[只读取证脚本](../../tests/fixtures/f14/web.mjs) · [改前](../../tests/fixtures/f14/before.log) · [②补拍](../../tests/fixtures/f14/before-reference.log) · [资质补拍](../../tests/fixtures/f14/before-docs.log) · [改后进度](../../tests/fixtures/f14/after-progress.log) · [改后资料库](../../tests/fixtures/f14/after-library.log) · [共用弹框复拍](../../tests/fixtures/f14/after-shared.log)

首轮在最后一张②删除确认截图前浏览器关闭。重新连接同一实例补齐该图。最终有 [25 张改前与参考图](../../tests/fixtures/f14/web/before/)、[24 张改后图](../../tests/fixtures/f14/web/after/)、[10 张逐项并排和 1 张共用弹框并排](../../tests/fixtures/f14/compare.log)。

[核验输出](../../tests/fixtures/f14/verify.log)显示 24 组同态页面的字段和操作控件摘要一致。③至⑥页面插件区域像素差为 0。四个普通弹框从边缘内收 7px 后的内容像素差为 0，边缘及阴影区单通道最大差值为 2。原件阅读区的动态水印和缩略图区域单独处理，未将这些区域计为样式差异。校验方式见[并排脚本](../../tests/fixtures/f14/compare.mjs)和[核验脚本](../../tests/fixtures/f14/verify.mjs)。

专用工作区 projects、library 按相对路径和内容汇总的 SHA-256 在[开始](../../tests/fixtures/f14/before.sha)与[结束](../../tests/fixtures/f14/after.sha)均为 `20c67ae989f194dfd66b3fa8a1461814e64f96f30a659f574008bfb698619fa7`。未改后端、真实数据或实例配置，未操作权限弹窗。[测试和证据均在本地忽略范围](../../tests/fixtures/f14/ignored.log)。未提交 Git，等待审核。
