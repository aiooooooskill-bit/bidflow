# F13 企业资料库视觉调整与核验记录

2026-12-19 · 已重建 [client.js](../bidflow/client.js)，等待审核。依据 [F13](F13-library-page.md)、[F11](F11-visual-pass-NOTES.md) 和 v3 的 [library()](../design/v3-interactive/index.html#L595)、[review(x)](../design/v3-interactive/index.html#L567)。

**审核入口**　[方案页头和空值](../../tests/fixtures/f13/web/01-modules.png) · [资质上传](../../tests/fixtures/f13/web/08-docs.png) · [财务上传](../../tests/fixtures/f13/web/14-finance.png) · [第 1 页差异](../../tests/fixtures/f13/web/26-review-1.png) · [第 2 页高亮](../../tests/fixtures/f13/web/27-review-2.png) · [字段对照表](../../tests/fixtures/f13/fields.tsv)

- 七个横向页签、主体切换、新增主体、各栏目入口和业务字段保持原样。保留已有模块分组、人员名单等栏目内部导航。没有新建资料分类导航、待处理页或统一上传流程。未改 PickUpload、知识页源码、后台、宿主 RPC、识别和确认规则。
- 34 组改前改后同态截图和 DOM 对照通过。11 次应用内弹框都打开后取消。另有 8 张 700px 窄屏实拍。
- **验证边界**　公司档案的“导入 Word 资料”选文件后会调用 [profileExtract](../preview/src/LibraryPages.js#L306)，[宿主实现](../bidflow/host/library.js#L101)会进入模型通道。只打开文件选择器并取消，未实拍抽取后的档案差异框。[原型档案核对](../../tests/fixtures/f13/web/proto/word.png)仅作视觉参考。已检查真实组件中的“选用、字段、新值、现值”顺序和逐项勾选代码，并在前端用例中验证营业执照档案差异的两个勾选框和逐页出处。未提交识别、导入、改归、保存或删除。

## C　上传入口

改前先查 [LibraryDocuments.js](../preview/src/LibraryDocuments.js#L29)。资质页头和卡片区各有一个“＋ 上传证件”，财务页头有一个“＋ 上传某一年”。都经 choose 和 open 打开原有 document 对话框，预选资质或财务。**只删除方案页头的“上传证件或报表”**，保留“导入 Word 方案”。没有增加入口，也没有删除 [DocumentDialog](../preview/src/LibraryPages.js#L90) 的同名标题、类型分支或替换提示。

[原件替换](../../tests/fixtures/f13/web/12-replace.png)仍提示“原件替换后，已选用它的项目将暂停使用，请重新选择。” [改归主体](../../tests/fixtures/f13/web/10-owner.png)仍提示保留原位置并暂停使用。逐一核对了四个删除框的原文。原版的暂停使用提示出现在替换和改归框，代表删除框另有停用人选和重新选择的提醒，未将其他文案移入删除框。

## A　样式清单

[改前逐行](../../tests/fixtures/f13/usage-before.log) · [改后逐行](../../tests/fixtures/f13/usage-after.log) · [全源码引用改前](../../tests/fixtures/f13/refs-before.log) · [改后](../../tests/fixtures/f13/refs-after.log) · [去重清单和差集](../../tests/fixtures/f13/style-inventory.log) · [样式表](../preview/src/library.css) · [共用控件](../preview/src/LibraryUI.js)

检索 Library*.js*、ProfilePage.jsx、Representatives.jsx、SubjectControls.jsx 和 PickUpload.jsx。下表各专用名省略相同前缀 `bf-lib-`，共用类写全名。按 class 去重，使用点从 82 类降至 51 类，其中 field 只剩 PickUpload。library.css 内专用名从 91 个降到 53 个，含知识页独用的两个。原始 grep 还命中 docs、finance 两个区块 ID 和页签 href，均照旧。finance 原本还作 class 使用，已删除该样式。没有旧名别名。

| 原专用名 | 处理 |
| --- | --- |
| button28、button32、red、link、fold | bf-button、bf-compact、bf-primary、bf-quiet、bf-danger、bf-link。常规 34px、紧凑 28px。编辑工具和表格折叠按钮也使用共用样式。移除 32px 参数和 [DeliveryPages](../preview/src/DeliveryPages.jsx#L635) 唯一外部传参，清掉 [delivery.css](../preview/src/delivery.css) 的旧链接覆盖。 |
| pill、tags、warn、ok、notice | bf-pill 及 amber、green、blue、red 变体，bf-row、bf-notice。识别中蓝，已确认绿，待确认或临期暖色，识别失败或过期红色。到期提醒仍用后端 due，前端只按本地今天区分过期和临期的颜色。未识别及取消用中性。 |
| overlay、dialog、actions、dialog-table | bf-overlay、bf-dialog、bf-stack、bf-modal、bf-dialog-actions、bf-scroll。删除 [client-main.js](../preview/src/client-main.js#L547) 中两条对项目内旧资料库弹框的覆写。人员起草行另用 bf-row。 |
| card、side、aside-title、bar、breadcrumb、doc-name、doc-section、profile-section、finance | bf-card、bf-side-card、bf-stack、bf-row、bf-med、bf-weight、bf-muted。主体条内用 bf-soft 和 bf-notice。取消按栏目硬编码的页面最小高度。 |
| table-wrap、certificates、certificate-actions、search180、empty-person、list-footer、attribute-name | bf-table、bf-table-card、bf-scroll、bf-table-detail、bf-row、bf-small、bf-search、bf-empty。撤销局部表头和行距覆盖，表头 8 × 14px，正文 11 × 14px。字段名沿用核对区 textarea 自适应高度。空值提示移至对应行。 |
| tabs、field | 资料库用 bf-flow 和 bf-labeled。证明页选择用 bf-chips。未增加菜单或折叠已有动作，原界面没有需合并的“⋯”菜单。 |
| check、pair、profile-actions、profile-bar、profile-prose、profile-side、profile-table、search220、tag | 检索无调用，删除旧 CSS。 |

| 保留的专用名 | 保留理由 |
| --- | --- |
| content、heading、heading-copy、columns、ink | 控制资料库容器、页头说明和响应式分栏，保留可点击标题的正文色。页头、分栏和标题色也有库外使用点。 |
| nav、nav-item、nav-label、groups、subject-nav、subject-item、subject-help | 模块和名单行需左右对齐计数、长名换行，档案主体默认标记分行。按钮外观由 bf-button 和 bf-quiet 提供。 |
| module-list、module-bar、modules-table、overview-side、module-side、mini-thumbs、thumb、portrait | 模块列表与分组、相关资料卡并排，控制长标题、搜索框可用宽度、表内横滚、横竖缩略图比例。 |
| editor、toolbar、prose、editor-image | 富文本正文、工具栏、折叠表格、图片预览和编辑区域的特有布局。 |
| profile-main、qual-grid、qual-card、doc-add、fin-table | 档案主栏伸缩、证件卡网格、卡内上传入口和报表最小宽度。 |
| people-side、person-editor、person-grid、role-box、cert-grid、bio、draft、scan-grid、scan | 人员和代表共用名单及详情分栏，岗位可移除，证书五列横滚，履历多行、起草操作和四类扫描件各有不同尺寸。 |
| case-list、queue、drop、over、files、invoice | 业绩列表和文件队列列宽、拖入反馈、合同顺序、连续页号和发票缩略图。 |
| review、review-grid、evidence、extra、reader、original | 核对值、可编辑属性名、出处按钮及差异提示的网格。右侧原件吸顶，窄屏上下排。保留 bf-scan-overlay 的水印和原文坐标框、PDF 文字高亮及返回定位。 |
| field、tabs、pill | [PickUpload](../preview/src/PickUpload.jsx#L26) 直接用 field，[WikiPage](../preview/src/WikiPage.js#L22) 直接用 pill 和 tabs。原规则有实际调用，未映射为共用类的别名。资料库组件内均已移除这三种写法。 |

**内联 style**　检索范围内前后均只有 [LibraryUI.head](../preview/src/LibraryUI.js#L33) 的动态列宽一处。它按调用方传入的比例渲染，模块为 48 / 16 / 12 / 24，财务为 14 / 40 / 20 / 26。保留原比例和顺序。范围外的 [ScanOverlay](../preview/src/ScanOverlay.jsx) 原图坐标值未改。

## B　文案和字段

| 位置 | 原句或原状态 | 现在 |
| --- | --- | --- |
| 方案列表副标题 | 投标人自己的素材，所有项目共用。项目设置、③ 资料选用、④ 补填和原件章节都从这里取。 | 投标人素材由所有项目共用，供项目设置、③ 资料选用、④ 补填和原件章节使用。 |
| 公司档案和模块编辑副标题 | 投标人自己的素材，所有项目共用。在这里单独维护，和任何项目无关。 | 投标人素材在这里独立维护，所有项目共用。 |
| 授权代表副标题 | 所有投标主体共用这份名单。新建项目时选择授权代表，团队人员另行登记。 | 所有主体共用。新建项目时选授权代表，团队人员另行登记。 |
| 方案列表适用场景 | 空值只显示“编辑”。整组为空时，页脚显示 `“适用场景”还没人填。填了以后，资料选用会更准。` | 每个空值显示“还没人填（填了资料选用会更准）”，保留“编辑”。移除重复的整组提示。 |
| 模块编辑适用场景 | 适用场景还空着。填了以后，资料选用会更准。 | 还没人填（填了资料选用会更准） |
| 资质、财务空列表或无匹配 | 原来只有卡片入口或空表头 | “还没有资质证件。”“没有匹配的资质证件。”“还没有财务报表。”“没有匹配的财务报表。” |
| 人员筛选无匹配 | 名单留空 | “没有匹配的人员。” |

其余副标题、已有的其他空态文字和输入框占位保持原样。用 bf-empty 统一说明层级。没有把适用场景提示写入数据。

### 实拍和原型对照

每个链接打开一张 4320 × 1216 三联图，由左至右为改前、改后、v3 原型。实页和原型视口均为 1440 × 1160。实页保留 DSH 宿主栏，原型使用本地 HTML 自带演示数据。没有同态页面的右栏取相邻区域，图头标明参照。原型结构、字段和示例数据未搬入客户端。

| 栏目与证据 | 核验内容 |
| --- | --- |
| [01 方案列表](../../tests/fixtures/f13/web/01-modules.png) · [02 覆盖确认](../../tests/fixtures/f13/web/02-import.png) · [03 无匹配](../../tests/fixtures/f13/web/03-empty.png) | 模块、字数、图片、适用场景四列及九行原顺序。宽屏缩略图回到右侧，组名、计数、来源、搜索和逐行编辑仍可见。 |
| [04 编辑](../../tests/fixtures/f13/web/04-module.png) · [05 删除](../../tests/fixtures/f13/web/05-module-delete.png) | 标题、分组、适用场景、来源、正文、图片及折叠表格保留。右侧三个操作在同一行。 |
| [06 基本信息](../../tests/fixtures/f13/web/06-profile.png) · [07 手填和代表](../../tests/fixtures/f13/web/07-profile-more.png) | 档案表头和 20 个键值行逐行相同。基本信息、手填字段、银行信息、法定代表人顺序相同。 |
| [08 资质](../../tests/fixtures/f13/web/08-docs.png) · [09 指定](../../tests/fixtures/f13/web/09-assign.png) · [10 改归](../../tests/fixtures/f13/web/10-owner.png) · [11 上传](../../tests/fixtures/f13/web/11-upload.png) · [12 替换](../../tests/fixtures/f13/web/12-replace.png) · [13 核对](../../tests/fixtures/f13/web/13-qualification.png) | 主体、待指定样本和展开动作保留。证件类型、持有单位、确认状态、到期日和操作不变。识别已确认与证件已过期分别标绿、红。核对区保留固定锚点和可增删关键属性。 |
| [14 财务](../../tests/fixtures/f13/web/14-finance.png) · [15 上传](../../tests/fixtures/f13/web/15-report.png) · [16 空态](../../tests/fixtures/f13/web/16-finance-empty.png) | 年度、文件、类型、操作四列。保留文件大小、失败说明和重试。空态占整行。 |
| [17 人员空态](../../tests/fixtures/f13/web/17-people.png) · [18 人员详情](../../tests/fixtures/f13/web/18-person.png) · [19 证书和履历](../../tests/fixtures/f13/web/19-person-more.png) · [20 花名册](../../tests/fixtures/f13/web/20-roster.png) · [21 删除](../../tests/fixtures/f13/web/21-person-delete.png) | 实际切换至 F2b 网页核验主体查看两人名单。10 个个人字段、常任岗位、证书五列、履历、扫描件和关联业绩次序相同。花名册可见同名人员选择。 |
| [22 业绩和队列](../../tests/fixtures/f13/web/22-cases.png) · [23 详情](../../tests/fixtures/f13/web/23-case.png) · [24 人员关联](../../tests/fixtures/f13/web/24-relations.png) · [25 删除](../../tests/fixtures/f13/web/25-case-delete.png) · [29 空态](../../tests/fixtures/f13/web/29-cases-empty.png) | 队列四列、列表六列，合同文件两份、连续三页及调序操作，发票附件区、项目经理、参与人员、甲方联系人和电话、只读推算保留。样例无已传发票。 |
| [26 合同编号](../../tests/fixtures/f13/web/26-review-1.png) · [27 合同金额](../../tests/fixtures/f13/web/27-review-2.png) · [28 证明页](../../tests/fixtures/f13/web/28-proofs.png) | 11 个合同字段、两路差异、双方全称页、金额页、签署盖章页及人工采纳勾选顺序一致。点出处后检查当前行、阅读器页号、摘句和可见高亮框。 |
| [30 代表资料](../../tests/fixtures/f13/web/30-agents.png) · [31 删除](../../tests/fixtures/f13/web/31-agent-delete.png) · [32 证件核对](../../tests/fixtures/f13/web/32-agent-review.png) · [33 有效期出处](../../tests/fixtures/f13/web/33-agent-2.png) · [34 新增](../../tests/fixtures/f13/web/34-agent-new.png) | 姓名、证件资料、职务、手机、邮箱和正反面选项不变。核对页从持证人第 1 页跳到有效期至第 2 页。该副本图片缺行框，核验了切图和摘句，原件框选以图 26、27 为准。 |

[原始改前](../../tests/fixtures/f13/web/before/) · [改后](../../tests/fixtures/f13/web/after/) · [原型](../../tests/fixtures/f13/web/proto/) · [窄屏](../../tests/fixtures/f13/web/narrow/) · [三联图映射](../../tests/fixtures/f13/boards.json)

[校验脚本](../../tests/fixtures/f13/verify.mjs)按 DOM 顺序对比表格每个单元格、档案行、标题、字段标签、输入值、选中和禁用状态、操作及正文。副标题单列核对，忽略宿主栏和原件图层中的动态水印。只对指定入口、空值提示和 PDF 适宽比例做归一化，详见 [34 组记录](../../tests/fixtures/f13/verify.log)。业绩阅读器因间距变化自动适宽从 85% 变为 84%。改后点击“合同编号 · 第 1 页”高亮 Order: BF-13，框约 145 × 27px，点击“合同金额 · 第 2 页”高亮 Fee: 125000.00，框约 165 × 27px，均实测在视口内。[跳页日志](../../tests/fixtures/f13/after-2.log)

## 验证命令与输出

先执行指定检索，[原始结果](../../tests/fixtures/f13/grep.log)仅命中 client.test.mjs 第 1266、1267、1279 行，均属同一用例。原来没有按钮位置断言。[原文件](../bidflow/test/client.test.mjs#L1223)直接更新，分组数按导航内按钮计数，保留四列宽度、跳转、关联和项目隔离断言，新增按钮位置、空值、四种状态色、到期色和档案逐项勾选断言。[更新后检索](../../tests/fixtures/f13/grep-after.log)

原用例内嵌 Python CLI 和写入人员、业绩的准备步骤。按本次不运行 Python 的约束，改用[本地前端夹具](../../tests/fixtures/f13/client-fixture.json)，取自改前专用实例的 snapshot 和 module 结果，保留原断言需要的 50 个模块、13 组、12 份未归属资料和默认主体。关联样本在内存构造。本次覆盖范围为前端渲染，不验证后端写入。

```sh
grep -n "bf-lib\|上传证件或报表\|导入 Word 方案\|还没人填" plugin/bidflow/test/*.mjs
d=tests/fixtures/f13
export TMPDIR="$PWD/$d/tmp"
npm --prefix plugin/preview run build
node --test --test-name-pattern='^资料库只显示库内素材与关联，不显示项目选用、审查缺件或团队岗位$' plugin/bidflow/test/client.test.mjs
shasum -a 256 -c "$d/build.sha"
```

- [构建](../../tests/fixtures/f13/build.log)输出“已生成插件客户端（13,873,636 字节）”。[SHA-256](../../tests/fixtures/f13/build.sha) 校验 OK。
- [前端输出](../../tests/fixtures/f13/client.log)为 tests 1、pass 1、fail 0、cancelled 0、skipped 0，耗时 194.67575 ms。没有运行其他用例、Python 测试、总套件或全流程。

### 专用 DSH Web

[实例核实记录](../../tests/fixtures/f13/instance.log)检查 npm 父进程、子进程命令、cwd、DSH_HOME 和五个工作区路径。先复用 PID 55716，构建后按 [核实脚本](../../tests/fixtures/f13/instance.command)停止该实例，确认端口释放后从仓库根目录执行 `./tests/dsh-web.command`。两轮构建后为 61449、62137，始终只监听 127.0.0.1:3080，最终实例保留运行。首轮复查修正了财务空态挤在首列、模块保存按钮换行和选中背景。首轮浏览器在代表核对时关闭，最终分两批重拍全部 34 个状态。

[浏览器脚本](../../tests/fixtures/f13/web.mjs)用实际 DSH Web 和真实插件。测试副本原无业绩，代表证件只有摘句而无行框。[临时夹具](../../tests/fixtures/f13/seed.mjs)只在专用 workspace/library 新建合成的两份 PDF、页行框和业绩记录、临时财务索引、手改标记的验收样组以及导入用文件。没有覆盖已有文件。验收样组专用于触发覆盖确认，未发送带确认令牌的导入请求。截图因此为 51 个模块、11 份未归属资料，与未加样本时的前端用例计数不同。

```sh
d=tests/fixtures/f13
zsh "$d/instance.command"
node "$d/web.mjs" inspect
node "$d/seed.mjs"
node "$d/web.mjs" before
node "$d/web.mjs" proto
# 构建后，在仓库根目录核验并重启。实例运行后继续核验。
zsh "$d/instance.command" restart
zsh "$d/instance.command"
node "$d/web.mjs" after modules profile docs finance
node "$d/web.mjs" after people cases agents
node "$d/web.mjs" narrow
node "$d/verify.mjs"
node "$d/compare.mjs"
node "$d/seed.mjs" clean
cmp "$d/before.sha" "$d/after.sha"
```

以上为本次取证步骤，before 使用改前实例。inspect 初次探查时拦住了只读 librarySession，核实为原件阅读所需后放行，前后正式取证日志均无拦截。原型只打开本地设计文件取参照画面。没有使用另一个服务、独立预览或模拟宿主验证插件。

[改前日志](../../tests/fixtures/f13/before.log) · [原型日志](../../tests/fixtures/f13/proto.log) · [改后第一批](../../tests/fixtures/f13/after-1.log) · [第二批](../../tests/fixtures/f13/after-2.log) · [窄屏日志](../../tests/fixtures/f13/narrow.log) · [尺寸与配图](../../tests/fixtures/f13/compare.log)

- 34 个宽屏状态主滚动区为 1160 / 1160px，8 个窄屏状态为 700 / 700px。11 个应用内弹框均宽 520px，实测在视口内居中，逐一点击取消。文件选择后会直接识别的入口在选择器处取消。
- 核验临时文件哈希后移除本次新增样本。专用资料库按文件路径及 SHA-256 排序的[改前](../../tests/fixtures/f13/before.sha)、[改后](../../tests/fixtures/f13/after.sha)清单均为 139 个文件，[逐字节相同](../../tests/fixtures/f13/restore.log)。未改真实资料库、知识库、项目或 eval。未调用模型、调整通道、操作权限弹窗、增加依赖或提交 Git。测试及证据均在本地忽略范围内。

## fix1

2026-12-19 · 按 [F13-fix1](F13-fix1.md) 修正方案列表和资料库前端用例。前文的 48 / 16 / 12 / 24 列宽和静态快照准备方式仅记录 F13 首版。本次未改字段、顺序、模块编辑页或其他栏目。

### 方案列表

[修正前后并排](../../tests/fixtures/f13/web/fix1-modules-compare.png) · [改前](../../tests/fixtures/f13/web/fix1-before-modules.png) · [改后](../../tests/fixtures/f13/web/fix1-modules.png) · [空间不足时的省略效果](../../tests/fixtures/f13/web/fix1-modules-1400.png)

[ModuleList](../preview/src/LibraryPages.js#L67) 的模块、字数、图片、适用场景改为 **40% / 12% / 10% / 38%**。[列表样式](../preview/src/library.css#L38)用固定表格布局，表头宽度包含内边距，末列左右各 8px。空值行用 `bf-lib-usage` 将提示和“编辑”横排，`white-space: nowrap` 禁止折行。空间不足时只有提示文本收缩，用 `overflow: hidden` 和 `text-overflow: ellipsis` 截断。`title` 保存完整的“还没人填（填了资料选用会更准）”。“编辑”不收缩，已填场景仍按原文显示。

[专用实例记录](../../tests/fixtures/f13/instance.log)核实启动命令、父进程、工作目录和环境后，先复用 62137 拍改前。第一轮实测表头内边距使末列只分到 225.66px，修正盒模型后重新构建并复拍。两轮重启均从仓库根目录执行 `./tests/dsh-web.command`，进程依次为 64507、65030，只监听 127.0.0.1:3080。

[改前测量](../../tests/fixtures/f13/fix1-before.log)和[最终测量](../../tests/fixtures/f13/fix1-web.log)均取无临时样组的专用副本，方案共 50 个，选中“服务方案”9 行。1440 × 1160 视口下表宽 643.91px，四列实测 257.56 / 77.27 / 64.39 / 244.69px。9 行的四列文本逐项一致，空值从两行变一行，常规行高 **64.59 → 43.80px**，末行 63.59 → 42.80px。9 行提示均完整可见。1400px 视口下末列 229.55px，9 行均显示省略号，完整 title 和同行“编辑”均通过检查。[1240px](../../tests/fixtures/f13/web/fix1-modules-1240.png) 下侧卡换行，末列 259.91px，9 行均完整显示。

### 用例和构建

[原用例](../bidflow/test/client.test.mjs#L1224)恢复 `copyProjects(t)`、Python CLI 的 `snapshot` 和 `module`，通过 `personSave` 和 `l2_helpers.case` 在隔离副本中写入人员、业绩和关联，再读 `snapshot`。业绩使用已有的本地识别结果，未调用模型。用例不再读取 F13 取证目录。

初始计数按原夹具断言，档案 14、模块 50、分组 13、待指定主体 12，资质、财务、人员、业绩均为 0。写入后另验人员 1、业绩 1、人工确认和双向关联。通过真实回读断言后，仅在内存中设置待确认及两路差异，以覆盖相应显示。保留 F13 的按钮位置、空值提示、四种状态色、到期色、逐项勾选及出处断言，补验完整 title 和新列宽。

```sh
mkdir -p tests/tmp
export TMPDIR="$PWD/tests/tmp" PYTHONDONTWRITEBYTECODE=1
npm --prefix plugin/preview run build
node --test --test-name-pattern='^资料库只显示库内素材与关联，不显示项目选用、审查缺件或团队岗位$' plugin/bidflow/test/client.test.mjs
```

[构建日志](../../tests/fixtures/f13/fix1-build.log)输出“已生成插件客户端（13,873,997 字节）”。[客户端 SHA-256](../../tests/fixtures/f13/fix1-build.sha) 校验 OK。[最终测试输出](../../tests/fixtures/f13/fix1-client.log)如下。

```text
✔ 资料库只显示库内素材与关联，不显示项目选用、审查缺件或团队岗位 (782.683708ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 919.427208
```

两轮构建后均只运行上述用例。截图使用 [web.mjs](../../tests/fixtures/f13/web.mjs) 的 `fix1-before` 和 `fix1`，并排图使用 [compare.mjs](../../tests/fixtures/f13/compare.mjs) 的 `fix1`。未运行 Python 测试套件或全流程，未提交 Git。等待审核。
