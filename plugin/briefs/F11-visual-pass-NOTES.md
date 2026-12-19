# F11 视觉统一校对与收尾审核记录

2026-12-19，按本次指令给出的 F10 已审核通过前提执行。[F10 记录](F10-home-page-NOTES.md)保留原样。依据 [F11 任务书](F11-visual-pass.md)、[v3 交互原型](../design/v3-interactive/index.html) 和 F0–F10 的实拍记录。已重建客户端，未提交 Git，等待审核。

**审核重点**　[首页](../../tests/fixtures/f11/web/01-home.png) · [项目头与进度](../../tests/fixtures/f11/web/06-progress.png) · [① 总览](../../tests/fixtures/f11/web/12-overview.png) · [② 目录](../../tests/fixtures/f11/web/17-outline.png) · [③ 资料](../../tests/fixtures/f11/web/20-pick.png) · [④ 补填](../../tests/fixtures/f11/web/21-fill.png) · [⑤ 审查](../../tests/fixtures/f11/web/22-review.png) · [⑥ 终稿](../../tests/fixtures/f11/web/25-final.png) · [成品](../../tests/fixtures/f11/web/28-document.png)

## 取样与边界

- [01–30 三联图](../../tests/fixtures/f11/web/)从左到右为改前、改后、原型。三列均用 Chrome 1440 × 1160 视口，原尺寸并排，另加 50px 标题条。两次实拍使用相同项目、页签和滚动目标。DSH 保留 280px 宿主栏，正文可用 1160px，打开预览时左区 579px。原型是独立文档，保持其自身布局。首页实页 11 条待办、原型 2 条，所以列表另截一张。没有替换示例数据。
- 进度、项目头、设置、解读和预览取 F9·上海银行。文件页取 F9·邮储的包 1。②、③、⑤、⑥ 和成品分别取 F9·目录、资料、补填与审查、终稿与成品。④ 取 F10·补填。详见 [F9 副本表](../../tests/fixtures/f9/copies.json) 和 [F10 副本表](../../tests/fixtures/f10/copies.json)。未修补旧副本。
- **未能重拍建项识别和分包确认**。[建项代码](../preview/src/client-main.js#L1904)在上传后用临时令牌调用 lots，随后才有识别结果和选包状态。已建项目没有回到该表单的入口。遵守只读、不上传、不调模型的约束，使用 [F0 两张历史实拍与原型已读取态](../../tests/fixtures/f11/web/38-recognition-reference.png)和当前客户端静态断言核对。图 38 没有改后实拍。原型也没有分包确认页。
- 31–37 补充菜单与对话框。历史列在图头标出来源及原始尺寸，等比放入 1440px 栏。指定资料没有同态旧图，只列改后和原型。原型无独立页面或同态弹窗时，图头标出相邻界面参照。
- [逐图尺寸记录](../../tests/fixtures/f11/dimensions.tsv)取自浏览器计算样式。表中首个主按钮指全局“新建项目”，关口摘要单独测量。窄屏只实拍首页、①、⑤ 三页，其余窄屏结论限于布局规则。

## 差异与处理

| 页面和证据 | 观察到的差异 | 处理与保留理由 |
| --- | --- | --- |
| [01 待办](../../tests/fixtures/f11/web/01-home.png) · [02 项目表](../../tests/fixtures/f11/web/02-projects.png) | 顶栏主按钮 32px、500，原型 34px、400。表头 12px、500，状态圆角只在首页是胶囊。 | **改** 为 34px 常规主按钮和 12px 常规表头，普通行内边距 11 × 14px。浅色统计卡沿用折叠和筛选。**留** 分包分组、翻页和时间条件，避免丢失实际查询范围。 |
| [03 行菜单](../../tests/fixtures/f11/web/03-home-menu.png) · [04 无匹配](../../tests/fixtures/f11/web/04-empty.png) | 首页另写菜单尺寸和定位。无匹配提示继承单元格颜色。原型首页搜索没有对应结果态。 | **改** 为共用菜单和 13px 次色空态。**留** 区分无待办、从未归档、筛选无匹配的原有文字，三种情况下一步不同。 |
| [05 新建](../../tests/fixtures/f11/web/05-create.png) · [38 识别与分包参考](../../tests/fixtures/f11/web/38-recognition-reference.png) | 原表单卡内距 18px，投标人字段纵排，文件框实线。识别、选包各有局部宽度和提醒样式。 | **改** 为 20px 卡内距、16px 小节标题、虚线文件框、按可用宽度排列的字段。识别说明用浅色卡，选包横条用暖色卡，表格区独立横滚。**留** 右侧说明、关口选择、识别差异、人工归属、预算与证据。原型仅示意自动读取，无法承载这些操作。 |
| [06 进度及标签](../../tests/fixtures/f11/web/06-progress.png) | 原标签栏是圆角卡、连线、当前页描边，和关口状态争夺注意力。进度页另写一套关口栏。 | **改** 为原型单行标签，当前页下划线，步骤状态由圆点或勾表示。高度 46 → 43px。复用 GateBar。**留** 进度页 16px、600 的行动标题及步骤说明，四阶段、子任务、会话和运行数据须能同时查阅。 |
| [07 项目头](../../tests/fixtures/f11/web/07-header-menu.png) · [08 重跑](../../tests/fixtures/f11/web/08-rerun.png) | 项目头“⋯”用单独的展开状态，登记结果常驻强调。重跑框内距 24px、圆角 16px、位置偏上。 | **改** 为共用原生菜单，停止用危险色，登记结果同级。弹框改为居中、20px 内距、14px 圆角。**留** 项目设置、暂停或继续、会话直达、重跑范围和影响提示，避免改变入口与风险提示。 |
| [09 项目设置](../../tests/fixtures/f11/web/09-settings.png) | 原型在对话框改投标人，实页是独立表单，宽度内联。 | **改** 为共用字段、标题、按钮和响应式限宽。**留** 独立页、只读提示及改选影响，已选材料会受设置影响。 |
| [10 原文菜单](../../tests/fixtures/f11/web/10-source-menu.png) · [11 文件与分包](../../tests/fixtures/f11/web/11-files.png) | 原型只有文件列表菜单，实页另有文件清单。原文件名、查看、来源说明层级混杂。 | **改** 为主文件名、次色说明、链接和胶囊标签，共用菜单外观。**留** “原文 ▾”按文件数量直开或展开的原逻辑、长名换行、嵌入件与包信息。原型栏均取原文菜单。 |
| [12 ① 总览](../../tests/fixtures/f11/web/12-overview.png) · [31 重做](../../tests/fixtures/f11/web/31-redo.png) | 关注、未提及、正常分别写卡片变体。侧栏叠加两套选择器，重做框与其他关口不齐。 | **改** 为暖色、浅色、普通卡和共用状态标签，侧栏按 7 × 12px 排，选中项 500。重做用弱按钮和共用弹框。**留** 重点提示维护入口、计数和知识页跳转，只调整所在行排版。 |
| [13 评分标准](../../tests/fixtures/f11/web/13-score.png) · [14 项目概况](../../tests/fixtures/f11/web/14-facts.png) | 客观标签单独定义，表头和依据列重复设定。 | **改** 客观用蓝色、主观用中性标签，表头与行距统一。**留** 多列评分表的 760px 最小宽、合并分组、独立横滚、客观公式和多来源核对。事实、条目、手工台账各用列宽 class。 |
| [15 预览](../../tests/fixtures/f11/web/15-preview.png) · [16 标注](../../tests/fixtures/f11/web/16-label.png) | 操作条 8 × 12px，原型 12 × 14px。标注另用 11px 方角小块。 | **改** 条内距、预览页签高度和标签外观，选中标注仍有描边。**留** 操作条置顶、多文件页签、章节锁定和定位提示，原件滚动时仍需可见。原型操作条在下方。 |
| [17 ② 目录](../../tests/fixtures/f11/web/17-outline.png) · [18 章菜单](../../tests/fixtures/f11/web/18-chapter-menu.png) · [19 改名](../../tests/fixtures/f11/web/19-rename.png) | 表格、菜单、危险色、调整按钮、弹框各自实现。 | **改** 为共用样式，保留左侧拖柄，删除用红色。实测关口到首块 16px。**留** 没有去向、不响应理由、重分配与拖放提示，保证能追溯条目。 |
| [20 ③ 资料](../../tests/fixtures/f11/web/20-pick.png) · [32 指定资料](../../tests/fixtures/f11/web/32-specify.png) | 关口 16px 粗体，选中筛选为黑底主按钮，状态混在说明里。 | **改** 关口 13px 常规，筛选轻底，缺资料、改写、留空用暖色，已选和适用用绿色。**留** 较长原因、缺口红字、右侧判断明细和操作，不把带依据的长段压成一枚标签。 |
| [21 ④ 补填](../../tests/fixtures/f11/web/21-fill.png) · [33 下一步](../../tests/fixtures/f11/web/33-next.png) | 关口过重，写作按钮用内联高度和属性选择器，表头及单元格另写。 | **改** 关口、按钮、表格、空态和对话框。**留** 自动保存反馈、按章计数、原件位置、长列最小宽和表内横滚，编辑控件需要空间。下一步只打开并取消。 |
| [22 ⑤ 审查](../../tests/fixtures/f11/web/22-review.png) · [23 导出菜单](../../tests/fixtures/f11/web/23-export.png) · [24 分组](../../tests/fixtures/f11/web/24-groups.png) · [34 未处理](../../tests/fixtures/f11/web/34-unhandled.png) | 提醒借用资料库警示样式，跳过与提交的层级接近，导出菜单宽度 160px。 | **改** 浅色提醒横条、弱化跳过、统一 190px 菜单，删除指定冗余句。**留** 人工核对、逐条依据、未处理二次确认及补件反馈，不能隐藏实际问题。 |
| [25 ⑥ 终稿](../../tests/fixtures/f11/web/25-final.png) · [26 检查表](../../tests/fixtures/f11/web/26-checks.png) · [35 未勾选](../../tests/fixtures/f11/web/35-verify.png) | 关口、检查状态、下载切换及提醒分类用多套样式。 | **改** 为共用关口、状态、芯片、横条和表头。自动通过和已勾为绿，未通过为红，线下及你来勾为暖色。**留** 实际自动检查范围、未通过原因、线下全选和分册下载，未改计数口径。 |
| [27 分册与份数](../../tests/fixtures/f11/web/27-volumes.png) | 原型用小对话框，实页可逐章调整。 | **改** 16px 标题、表头、按钮与切换样式。**留** 整页及册内拖动、封套信息和份数编辑，原型对话框容不下编辑表。 |
| [28 成品](../../tests/fixtures/f11/web/28-document.png) · [29 选句](../../tests/fixtures/f11/web/29-sentence.png) · [30 句菜单](../../tests/fixtures/f11/web/30-document-menu.png) · [36 重写](../../tests/fixtures/f11/web/36-rewrite.png) · [37 章菜单](../../tests/fixtures/f11/web/37-doc-actions.png) | 原显示范围采用分段控件，章、句菜单用局部定位。 | **改** 为共用筛选芯片和原生菜单，工具栏白底，列距 24 → 20px。**留** 14px 宋体正文、原有批注、上下条导航、章节操作和逐句编辑。整章菜单比原型多，右列参照正文工具区。 |
| [首页 700](../../tests/fixtures/f11/web/after/01-home-700.png) · [① 700](../../tests/fixtures/f11/web/after/12-overview-700.png) · [⑤ 700](../../tests/fixtures/f11/web/after/22-review-700.png) | ①⑤ 项目页签换行，原高 82px。顶栏和项目操作容易只剩一个按钮折行。 | **改** 为页签单行可横滚，实测 43px。压缩顶栏搜索框，项目标题与操作分行，关口内距 14 × 16px。三页主滚动区均为 700 / 700px。**留** 宽表自身可滚动，避免把多列内容截掉。 |

## 共用实现和删除清单

[使用点和内联样式记录](../../tests/fixtures/f11/usage.log) · [基础样式](../preview/src/client-main.js#L269) · [预览样式入口](../preview/src/preview.css)

| 原实现 | 收拢后 |
| --- | --- |
| ①②⑤ 局部覆盖，③④⑥ 继承旧默认，进度单独写壳 | [GateBar](../preview/src/GateBar.jsx)覆盖六关口和进度，进度 CurrentGate 仍负责生成步骤、说明和原动作。普通关口内距 16 × 20px，间距 12px，摘要 13px、400。 |
| 首页、重点提示、分包横条、说明卡分别写背景和边线 | bf-card、bf-warm、bf-soft 共用 12px 圆角。⑤⑥ 的 [DeliveryReminders](../preview/src/DeliveryPages.jsx#L366) 使用 bf-notice，保留展开内容和查看位置。暖底沿用既有 amber 变量，未引入原型额外色值。 |
| 首页专用蓝色、客观标签、资料状态字色、终稿资料库标签 | bf-pill 加 amber、green、blue、red 变体。等你处理、关注为暖色，正常、已出终稿为绿，运行中、客观为蓝，已暂停、已归档、未提及、主观为中性。原文段落和目录条目也使用这组样式。 |
| 首页、资料、成品、下载分别实现选择态 | bf-chips 依据各控件已有的 aria-current、pressed、selected、checked 显示状态。项目流程用 bf-flow，保留八个入口。统计和结果登记保留原有单选组键盘逻辑。 |
| 多档行内高度与各页覆写，多个表格、链接、弹框页脚 | bf-button、bf-primary、bf-quiet、bf-compact、bf-danger，普通 34px，紧凑 28px。bf-table、bf-table-detail、bf-empty 统一表头、行距、次级字和空态。bf-link 与 [SourceLocations](../preview/src/SourceLocations.js) 的 bf-location-link 共用链接规则，位置提示及展开逻辑不变。bf-dialog、bf-dialog-actions 共用弹框与操作行。 |
| 首页与目录复制键盘处理，审查单独导出，项目头与成品独立“⋯” | [MoreMenu](../preview/src/MoreMenu.jsx) 统一原生 popover、菜单项、Esc、上下键与边缘翻转。六处实测弹层在视口内。“原文 ▾”共用 bf-menu 外观，保留按文件数分流的逻辑。 |
| client-main.js 原有 23 个 style 属性 | 剩 3 个动态值，分别为图表列数、柱高、打开预览后的遮罩右距。新建、设置、分包、表头、按钮和提示的静态样式移入 class。评分条比例仍按数据计算。维持浅色主题。 |

**删除核对**　[候选扫描](../../tests/fixtures/f11/candidates.log) · [源代码引用](../../tests/fixtures/f11/refs-before.log) · [样式引用](../../tests/fixtures/f11/refs-css.log) · [二次核查](../../tests/fixtures/f11/refs-cleanup.log) · [变量检查](../../tests/fixtures/f11/refs-extra.log) · [最终检索](../../tests/fixtures/f11/refs-final.log) · [含历史夹具的检索](../../tests/fixtures/f11/refs-all.log)

- 删除已无使用者的 bf-read-gate 及 copy、title、summary，bf-org-dialog-hint。删除旧关口覆盖、bf-actions、bf-flow-link、bf-gate-current/done/todo、bf-menu-result 及多套固定最小页面高度。bf-dashed 仍用于进度审查分支。
- 合并后移除首页、目录和审查的专用 more/menu 选择器，成品原 MoreMenu 本地实现改为 DocumentMenu 提供条目。删掉项目头“更多”专用的条件菜单和 SVG。旧的 bf-outline-menu- 前缀仍是元素 ID，bf-read-gate 仅见于禁止回归的测试断言。
- 删除旧 bf-tabs、bf-org-filter 系列、bf-written-mode、bf-written-button 和按 style 文本匹配高度的规则，bf-org-confirm、bf-outline-big/adjust/danger、bf-interpret-redo、bf-org-table、bf-org-ok/warn/error、bf-objective、bf-focus-alert/absent、bf-del-failed、bf-outline-chip、bf-label-chip、bf-chip-on、bf-written-link、bf-file-link、bf-interpret-link、bf-read-nav 和分散的对话框操作行。资料库自身的标签与通知仍有调用，不删除。
- 移除颜色键 connector、interpretRing、orgRed、orgRedText、written-paper-shadow、written-program、written-switch-shadow。原件选项分隔线原先引用未定义的 bf-line，已改用 bf-rule。PDF 高亮原色收为 bf-pdf-highlight 变量。
- 删除文案键 chooseReview、confirmAndContinue、stepReview、pvFonts、unlocatedFact 和 [审查冗余句对应键](../preview/src/delivery-locale.js)。动态取值的 gateHelp、archiveNote、pick 筛选、embedded 类型、任务状态和远程预览错误保留。旧测试基线与历史生成脚本中找到的旧字串不属于现行客户端，未动历史存档。除指定删除外，无文案语义变更或待裁决的改词。

## 回放、构建和验证

[本地 test_w.py](../../tests/fixtures/l3-w/test_w.py#L325) 的两个测试均保留。test_wiki_counts 核对测试知识库的 8 个生效页、步骤路由、非空正文、无旧步骤号和样例名称，继续检查实际题数。test_w4_w13_ui 用 [原 ui.mjs](../../tests/fixtures/l3-w/ui.mjs)聚焦默认首十条以外的 R490，核对理由中的 R491 实际归属 V1C05。用 originalRows 计算改选后的三行，核对合同只跟随对应行、第三行待补、金额换算和正文展示。首轮把表头也计入三行，已限定 tbody 后重跑通过。

[客户端原测试](../bidflow/test/client.test.mjs)直接更新组件展开、菜单关联和表格、提醒选择器。保留上下移禁用、操作回调和导航断言，增加各菜单 ID 关联、锁定目录 18 个触发器、建项识别及分包样式、冗余句不出现的断言。[F5](../../tests/fixtures/f5/web.mjs)、[F7](../../tests/fixtures/f7/web.mjs)、[F10](../../tests/fixtures/f10/web.mjs)历史浏览器脚本仅原位更新选择器，未执行其写流程。

```sh
d=tests/fixtures/f11
export TMPDIR="$PWD/$d/tmp" PYTHONDONTWRITEBYTECODE=1
rg -n 'className|bf-|<(div|span|button|table|nav|section)|\.css|\.jsx|页面结构|querySelector|\.html|client\.js|renderTo|markup|aria-|data-|popover' plugin/bidflow/test/host.test.mjs
npm --prefix plugin/preview run build
node --test plugin/bidflow/test/client.test.mjs
.venv/bin/python tests/fixtures/l3-w/test_w.py
```

| 项目 | 最终结果 |
| --- | --- |
| [客户端](../../tests/fixtures/f11/client.log) | tests 16，pass 16，fail 0，skipped 0，15311.623958 ms。首轮组件展开与章菜单文本断言失败，已按真实 DOM 和原文修正。 |
| [Host 检索](../../tests/fixtures/f11/host-grep.log) | 0 matches。无前端页面结构或 class 断言，未运行 Host 用例。 |
| [Python](../../tests/fixtures/f11/python.log) | Ran 17 tests in 17.941s，OK。只运行指定文件。 |
| [构建](../../tests/fixtures/f11/build.log) · [字节数](../../tests/fixtures/f11/size.log) · [SHA-256](../../tests/fixtures/f11/build.sha) | [client.js](../bidflow/client.js) 从 13,880,979 到 13,870,661 字节，减少 10,318 字节，约 0.074%。 |

### 专用 Web 与截图

[进程记录](../../tests/fixtures/f11/instance.log)核对父进程、DSH Web 命令、cwd、DSH_HOME、五个工作区目录及监听地址。复用 F10 的 74742，构建后仅停止核实过的实例，端口释放后从仓库根目录执行 `./tests/dsh-web.command`，依次为 39485、41807、43956。全程 127.0.0.1:3080，最终实例保留运行。核验沿用 [F10 脚本](../../tests/fixtures/f10/instance.command)，执行时只把日志目录换到 F11。

[截图脚本](../../tests/fixtures/f11/web.mjs)限制为只读请求。改前浏览器在终稿前关闭，重新打开同一实例补齐终稿与成品。改后 ⑤ 有 4 组未处理、⑥ 有未勾选项，核实条件后只查看二次确认框并取消。未提交、下载、保存、上传、执行重写或启动流程。

```sh
node tests/fixtures/f11/web.mjs before
node tests/fixtures/f11/web.mjs before final doc
node tests/fixtures/f11/web.mjs proto
node tests/fixtures/f11/web.mjs after home progress files read
node tests/fixtures/f11/web.mjs after outline pick fill review final doc
node tests/fixtures/f11/compare.mjs final
node tests/fixtures/f11/verify.mjs
```

[改前](../../tests/fixtures/f11/before.log) · [改前续拍](../../tests/fixtures/f11/before-2.log) · [原型](../../tests/fixtures/f11/web-p.log) · [首页到解读](../../tests/fixtures/f11/web-a.log) · [目录到成品](../../tests/fixtures/f11/web-b.log) · [尺寸与文件校验](../../tests/fixtures/f11/verified.log)

最终 37 张 1440px 实拍、3 张 700px 实拍，40 张主滚动区均无横向溢出。另有 30 张同宽三联、7 组补充对照、1 张 F0 历史参考。最初复查发现目录间距缺失，已恢复并实测 16px。窄屏顶栏按钮单独折行也已修正。

专用工作区 projects、library、wiki、eval、pending 的文件按路径及 SHA-256 排序汇总，[开始](../../tests/fixtures/f11/before.sha)和[结束](../../tests/fixtures/f11/after.sha)均为 `3db095a5bcc1d47aa5891c6a70640c5e9df866f09582030391d5fb35feae2695`。未触碰真实项目、受限目录、后端和实例配置，未操作权限弹窗，未跑总套件、全流程或模型。没有新增依赖，测试及图片仅在本地忽略范围。
