# F9 · 原文改为右侧预览

按用户说明，F8 已审核通过。[任务书](F9-remove-source-page.md)与[原型](../design/v3-interactive/index.html#L356)确定项目头入口和八个项目标签。复用现有 DSH 预览、项目菜单与定位组件。

## 删除前清单

下表为改动前行号。保留[检索命令](../../tests/fixtures/f9/grep.command)、[逐行命中](../../tests/fixtures/f9/before.log)、[client.test.mjs 的 source 与原文](../../tests/fixtures/f9/client-grep.log)和[host.test.mjs 对照](../../tests/fixtures/f9/host-grep.log)。前端路径相对 plugin/preview/src。

| 文件与行号 | 出处与处理范围 |
| --- | --- |
| client-main.js 35、38、78–79、96、109、118–126、131–132 | 标签、空上传提示、章节筛选、切段、统计、侧栏、反向链接文案。保留共用的招标原文标题、标注和改派对话框文字 |
| client-main.js 393、395、469–474、480–481、506–507、518–539、545–551、561、564–571，files.css 37 | 原文页布局、筛选、切段按钮、章节选择、详情及窄屏样式，空上传样式。保留解读导航、预览操作条及共享高亮色 |
| client-main.js 640、914、942、1063–1104 | 占位标题、项目头文件数、原文标签、进度文件卡和空补充入口 |
| client-main.js 1190–1196、1212、1215–1245、1247–1331、1333–1419 | 类型排序、段落锚点、统计、默认选中和节选、关联信息、SourceDetails 旧整页与紧凑分支、SourcePage 本体 |
| client-main.js 1824、1921–1923、2199–2202、2212、2217、2269–2270、2294 | 路由与加载、仅 ① 取当前段落、页面注册和 key、预览操作条、测试导出 |
| OrganizationPages.js 166，FilePages.jsx 29、45–68 | ③ 无引用时跳原文，文件页跳原文及空上传入口 |
| client-main.js 816、850–855、1075、1094、1104、1334、1374、1381 | 新建、进度、原文共用同一未开放提示。已有补充件的真实查看功能保留 |
| plugin/bidflow/test/client.test.mjs 405、532–542、893–930、1406–1409、2148、2165 起 | 原文路由、浏览切段、侧栏、九标签、空入口测试。带 unit 的 navigate('source', …) 仅在测试中找到 |
| plugin/bidflow/index.js 188、257、260 | 保留 source、correctLabel、assignSource RPC。client.js 由构建生成 |
| WikiPage.js 191–200、208、218，bid/wiki_review.py 16–18、202 | 追加检查动态导航时发现知识库「看它用在哪」会把 parse、map、label 的步骤元数据发给 navigate。修改前已追加到检索记录。此处无 unit，由前端按步骤直接打开目标项目原件或文件清单 |

## 实施结果与功能去向

2026-12-19 完成，等待审核。项目标签为「进度 | ① 解读 | ② 目录 | ③ 资料 | ④ 补填 | ⑤ 审查 · 可选 | ⑥ 终稿 | 成品」。已删除原文页、注册、占位标题、路由和切段界面，未增加跳转兼容。[改后检索](../../tests/fixtures/f9/after.log)及[构建产物检查](../../tests/fixtures/f9/bundle-check.log)可查。

| 原有行为 | 现在的入口 |
| --- | --- |
| 逐章阅读、看 Word 或 Excel | [项目头](../preview/src/client-main.js#L841)的「原文 ▾」在项目设置旁。单原件直接预览，多文件使用 status 返回的 source 文件名及顺序，按文件取原件。分包子项目只列本包清单，转换件、嵌入件与已有补充件保留在文件页 |
| 按章翻切段、类型筛选、搜索 | 切段列表删除。① 各份解读按类型查看，原文段落搜索覆盖标为「无」的段落。整份按原件阅读 |
| 标注、台账、写入去向与反向链接 | [SourceDetails](../preview/src/client-main.js#L1159)仅承担定位后的操作条，显示章节、标注、修正和改派。台账与引用在①和成品「原文对照」核对，归章在②核对。删除旧页的摘要栏和返回解读链接 |
| ＋ 补充文件 | 空入口和未开放提示全部删除。新建项目添加主文件或需求附件、进度查看已有补充件、文件页按名称查看均保留 |

### 入口与定位

- [进度卡](../preview/src/client-main.js#L1021)和项目头的份数链接以实际文件数分流，单份直接预览，多份进文件页。原文菜单与更多菜单共用按钮、菜单、点外部与 Esc 收起行为。分包只有一个原件时也展示文件名和末项「文件与分包 ›」，确保分包入口可达。普通单文件无需菜单。
- [文件页](../preview/src/FilePages.jsx#L45)单件「查看原文」直接预览。多件时已在文件清单中，移除重复跳转，点击文件名或「查看」预览对应文件。[③ 缺件](../preview/src/OrganizationPages.js#L166)有 refs 传第一段和标题，无 refs 直接打开原件，不猜段号。
- [知识库](../preview/src/WikiPage.js#L191)按步骤选取使用项目。[打开目标项目](../preview/src/client-main.js#L1858)时先读 status，单件在目标项目进度旁显示原件，多件进文件页。后端步骤元数据未动，前端不再将上述三个步骤的 route 传给 navigate。
- [SourceLocations](../preview/src/SourceLocations.js#L74)原有链接已传 unit，连续引用附带 following。①②③⑤⑥及成品的现有定位没有缺段号。此前[活动段落](../preview/src/client-main.js#L2010)只在①读取，④和成品也没有加载完整索引，导致定位后缺操作条。现[页面与索引并行读取](../preview/src/client-main.js#L1724)，保留成品的 chapter 参数，项目设置不取索引。已定位的段落在当前预览标签上取操作条，直接查看原件时无需选段。
- **④ 补填是补上的入口**。原来的「查看依据」说明证明材料的选用，并无招标 unit。现在[按章节选定一章](../preview/src/WrittenPages.js#L514)后，按该章 entries 查台账 refs，通过共用位置组件定位。只展示本章实际引用，「全部」或没有引用时不显示，避免把材料占位文字当成原文。
- 修改标注沿用 correctLabel。改派沿用 source.assignable 和 assignSource，② 确认或自动通过后可选，否则按钮禁用并显示「② 确认目录后可用」。不改变分派规则。

## 定向测试与构建

在仓库根目录执行。原有两个本地测试文件均直接修改，未创建副本。临时目录在本地 tests 下。Node 测试调用项目已有命令读取隔离夹具，宿主用例仅用原有测试替身。未改后端，未另跑 Python 测试、suites.sh 或全流程，未调用真实模型。

```sh
grep -n "source\|原文" plugin/bidflow/test/client.test.mjs
grep -n "source\|原文" plugin/bidflow/test/host.test.mjs
export TMPDIR="$PWD/tests/fixtures/f9/tmp" PYTHONDONTWRITEBYTECODE=1
npm --prefix plugin/preview run build
node --test --test-name-pattern='^真实原文和台账|^插件主页面渲染两套项目夹具副本的进度、原文、解读|^④补填、成品及逐章批注静态渲染|^⑤⑥分册静态渲染|^新建、改归属、投包卡片|^项目头原文 ▾|^用项目夹具副本定位逐页文字' plugin/bidflow/test/client.test.mjs
node --test --test-name-pattern='^项目夹具副本读取原文、复核、定向重做和关口放行|^多文件分包、人工归属、父子项目、嵌入来源及补充清单|^页面 RPC 与对话工具共享项目状态及操作|^④、成品与批注 RPC 在上海银行副本上独立调度、保存和撤销' plugin/bidflow/test/host.test.mjs
```

| 输出 | 核对结果 |
| --- | --- |
| [已生成插件客户端，13,877,964 字节](../../tests/fixtures/f9/build.log) | [client.js](../bidflow/client.js) 比改前 13,889,258 字节减少 11,294 字节 |
| [客户端 7 通过，0 失败，12,663.34 ms](../../tests/fixtures/f9/client.log) | 原第 43 行的范围引用、两套项目夹具、八标签、原件菜单、进度和文件页、③ 空 refs、④ 章节依据、操作条状态和参数、成品、知识库动态入口 |
| [宿主 4 通过，0 失败，24,067.48 ms](../../tests/fixtures/f9/host.log) | P2 浦发 553 段、上海银行 954 段。source 返回的台账引用能解析到单元，assignable 分别为否、是。核对 firstWord、locateWord、成品来源、分包组件与 viewPath、嵌入 Excel 归属 |

## 专用 DSH Web 核对

初查 3080 无监听，使用仓库根目录的 `./tests/dsh-web.command`。每次构建后用[实例核实脚本](../../tests/fixtures/f9/instance.command)核对 npm 父进程、DSH 命令、cwd、DSH_HOME 和五个目录，只停止匹配进程，确认退出且端口释放后执行同一命令。全程使用 127.0.0.1:3080，[进程记录](../../tests/fixtures/f9/instance.log)为 54897 → 59822 → 60073 → 67536。最后一次为窄屏菜单调整，已在重启后复测切换与标注留存。

[准备脚本](../../tests/fixtures/f9/prepare.mjs)仅在 tests/.dsh-web/workspace/projects 下新建[批次 648806 的暂停副本](../../tests/fixtures/f9/copies.json)，不复制原会话绑定。仅在副本重设项目名、时间与父子对应关系，缺少 focus 的测试夹具沿用本地夹具做法，按 views 状态补齐该步骤。[浏览器脚本](../../tests/fixtures/f9/web.mjs)使用 Chrome 打开专用 Web 的 bidflow，限制项目写操作，检查定位请求的 unit、页码、浏览器 CSS 高亮范围与预览可视区相交、操作条及禁用状态。

```sh
node tests/fixtures/f9/prepare.mjs
# 各模式单独执行。edit 只在新副本上运行一次，留存复查使用 verify。
node tests/fixtures/f9/web.mjs single
node tests/fixtures/f9/web.mjs multi
node tests/fixtures/f9/web.mjs lot
node tests/fixtures/f9/web.mjs excel
node tests/fixtures/f9/web.mjs outline
node tests/fixtures/f9/web.mjs pick
node tests/fixtures/f9/web.mjs fill
node tests/fixtures/f9/web.mjs review
node tests/fixtures/f9/web.mjs final
node tests/fixtures/f9/web.mjs doc
node tests/fixtures/f9/web.mjs edit
node tests/fixtures/f9/web.mjs verify
node tests/fixtures/f9/prepare.mjs verify
```

### 原件与文件页

| 副本与日志 | 截图和结果 |
| --- | --- |
| [上海银行](../../tests/fixtures/f9/single.log) | [项目头](../../tests/fixtures/f9/web/01-单原件.png)和[进度文件卡](../../tests/fixtures/f9/web/02-进度单原件.png)均直接打开同一原件 |
| [邮储 · 包1](../../tests/fixtures/f9/multi.log) | [三份文件及末项](../../tests/fixtures/f9/web/03-多文件菜单.png)依清单顺序，Esc 可收起。[选中 Word](../../tests/fixtures/f9/web/04-多件预览.png)可见正文。菜单末项与进度链接均进入[文件页](../../tests/fixtures/f9/web/05-文件与分包.png)，[点击文件名](../../tests/fixtures/f9/web/05b-文件名预览.png)可看原件 |
| [邮储 · 表格切换](../../tests/fixtures/f9/excel.log) | [评分表](../../tests/fixtures/f9/web/04b-评分表.png)预览时缩窄至 1190 px，发现[原菜单左侧裁切](../../tests/fixtures/f9/web/04c-修复前菜单裁切.png)。修正项目区小于 520 px 时的对齐，[菜单左缘从 134 移至 306 px](../../tests/fixtures/f9/web/04c-预览中换文件.png)，位于插件左缘 280 px 以内，能[换回 Word](../../tests/fixtures/f9/web/04d-表格切换到正文.png) |
| [撮合 · 包1](../../tests/fixtures/f9/lot.log) | [一份组成文件及文件与分包](../../tests/fixtures/f9/web/06-分包单文件菜单.png)，[选中预览](../../tests/fixtures/f9/web/06b-分包原件.png)，[文件页含已去重说明与嵌入件](../../tests/fixtures/f9/web/06c-分包文件页.png)，[查看原文](../../tests/fixtures/f9/web/06d-文件页单原件.png) |

### 原文依据、标注与改派

表中页码均为预览页码。七页实点都出现高亮和操作条。Excel 实测的是文件预览与切换，段落定位取样使用 Word 原件。

| 页面与日志 | 定位与操作条 |
| --- | --- |
| [① 解读](../../tests/fixtures/f9/single.log) | [采购人 U0004，第 2 页](../../tests/fixtures/f9/web/07-解读依据.png)。改派禁用且提示原因 |
| [② 目录](../../tests/fixtures/f9/outline.log) | [R006 看原文 U0032，第 5 页](../../tests/fixtures/f9/web/12-目录依据.png)。尚未确认，改派禁用 |
| [③ 资料](../../tests/fixtures/f9/pick.log) | [企业资格证明 U0280，第 38 页](../../tests/fixtures/f9/web/13-资料依据.png)。已确认目录，可[打开改派选章](../../tests/fixtures/f9/web/14-改派章节可用.png)，取消未提交 |
| [④ 补填](../../tests/fixtures/f9/fill.log) | [认证与服务承诺 → 本章原文依据 U0236，第 35 页](../../tests/fixtures/f9/web/15-补填章节依据.png) |
| [⑤ 审查](../../tests/fixtures/f9/review.log) | [展开 R001 组 U0048，第 9 页](../../tests/fixtures/f9/web/16-审查依据.png) |
| [⑥ 终稿](../../tests/fixtures/f9/final.log) | [递交前检查 U0108，第 17 页](../../tests/fixtures/f9/web/17-终稿依据.png) |
| [成品](../../tests/fixtures/f9/doc.log) | 选第 7 段句子打开原文对照。[定位按钮](../../tests/fixtures/f9/web/18-成品原文对照.png)和[位置1](../../tests/fixtures/f9/web/19-成品位置.png)均到 U0287，第 38 页，浏览器检出两段高亮范围 |

**一次标注修改**　F9·上海银行·648806 在①搜索「２．２　网上提交登记」。[第 7 页原标注为无](../../tests/fixtures/f9/web/08-标注修正前.png)，[改为事实并填写说明](../../tests/fixtures/f9/web/09-修正标注.png)，[保存后](../../tests/fixtures/f9/web/10-已保存.png)搜索结果同步变化。[写入日志](../../tests/fixtures/f9/edit.log)只有一次 correctLabel。[重启重进截图](../../tests/fixtures/f9/web/11-重进标注已保存.png)及[复读日志](../../tests/fixtures/f9/verify.log)确认已留存。

[最终校验](../../tests/fixtures/f9/audit.log)逐项比对标注，仅 U0037 有变化。排除新建的 F9 副本后，专用工作区已有项目与 eval、library、wiki 合并内容的 SHA-256 前后一致。既有项目未写入，未改真实数据、通道或密钥，未操作权限弹窗。测试与截图在本地忽略目录，未新增依赖，未提交 Git。
