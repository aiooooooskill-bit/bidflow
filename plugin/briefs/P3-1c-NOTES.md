# P3-1c 插件页内文件预览

## 项目路由与会话

- 以 `plugin/preview/ref/bidflow-before-session-tab` 恢复插件主页面。总览进入进度，原文、① 解读等项目子页在同一插件组件内切换。移除了 `conversation.view` 动态注册、前台会话监听、自动点项目标签、首条消息补发，以及专用的绑定会话列表和 `seeded` 写入。旧的绑定记录仍可读取。
- “打开总控会话 ↗”和新建时勾选的“开始后打开总控会话”保留跳转。预览按实际工作区取得项目会话，必要时用 `bidflow` 预设创建，命名为 `bidflow · <项目>`，原子保存会话 ID。预览调用中只有会话授权、读取和转换。
- 保留 P3-1b 的窄栏章节下拉、选中段落下方的详情与操作、进度文件卡的草稿预览、按实际工作区绑定旧会话以及归档时的会话联动。项目进入预览后仍可继续查看和修改当前项目。
- `locateWord` 返回完整原 Word 的工作区相对路径和所选段落原文。引擎的 `locate-word` 返回段号和原文，已移除 Word 摘录生成。保留 `firstWord` 和 `viewPath` 的相对路径组成，并扩展 `viewPath` 到项目的招标文件和补充文件目录。Host 在返回路径前检查文件和目录。

## 与确认图对照

| 位置 | 实现 |
| --- | --- |
| 顶栏和项目页 | 插件导航横跨页面。右侧展开时，左侧仍可操作。按左栏实际宽度在 900 px 切换布局。窄栏收起章节树和右栏详情，改用章节下拉并在选中段落下显示操作。关闭预览后随可用宽度恢复布局。 |
| 预览面板 | 默认占页面 50%，拖动左边缘调整，键盘左右键也可调整。宽度存入 `localStorage`。文件以会话和相对路径去重，切换项目时清空文件标签。右侧的缺失字体、刷新、系统应用打开和关闭按图排列。缺失字体提示沿用 DSH 原文。 |
| Word、PPT、PDF | DOC、DOCX、PPT、PPTX 经 `officeKit.render` 转为 PDF，预览期间显示“正在转换…”。转换失败显示原因，保留系统应用入口。PDF 直接读字节。使用官方 PDF.js 逐页画布、可选择文字层以及适应宽度和缩放。 |
| 在 Word 中定位 | 用完整 PDF 的文字流搜索选中段落，处理常见的换行、分块、全半角和表格分隔。匹配后滚到段落位置并高亮，顶部显示段号和页码。无法匹配时停在第 1 页，显示“未能定位到该段”。 |
| Markdown | “在侧栏看 Markdown”使用 GFM 文档解析、表格、列表、任务清单、代码块、脚注和可点击的 HTTP、HTTPS、邮箱链接。预览正文及表格采用确认图密度。数学公式、Shiki 高亮、链接悬浮卡片和本地文件委托省略，Markdown 内嵌的栅格图片可显示。 |
| Excel、CSV、TSV | 官方表格解析在独立 Worker 中运行。FortuneSheet 提供只读表格、工作表和滚动。加载器缺少 `react-dom` 时，把同一解析结果渲染为只读 HTML 表格，保留工作表、合并单元格和列宽。 |
| 图片、纯文本、代码、HTML | 图片用 Blob URL 和官方共享缩放区，可拖动画面。纯文本按行显示，代码增加行号、换行和复制。HTML 沿用官方静态模式，在沙盒 iframe 内展示。 |
| 招标文件和补充文件 | 进度文件卡和项目头部的单份招标文件可直接预览，多份在“招标文件”页选择。该页列出真实文件名及预览入口。原文、解读、项目文件及生成的响应文件草稿共用预览面板。结构化原文依据编号仍可跳到“原文”页对应段落。 |

文件字节通过 `remote.workspaceFiles.readBytes` 读取，Office 转换走 `remote.officeKit.render`，系统打开用 `remote.session.openWorkspacePath`，路径取自已经过会话授权的 `stat`。转换缓存沿用官方并发合并、取消、限额与淘汰规则。每次复用前重新验证授权、文件版本及转换服务代次。源版本或转换代次改变后重新转换。

## 官方源码移植清单

原路径均相对于 `plugin/preview/vendor/dsh/`，新路径均相对于 `plugin/preview/`。表中的 `预览源码/` 指 `ui-sidebar-documentpreview/src/client/`，`原语 Markdown/` 指 `ui-primitives/src/client/markdown/`。移植源为 MIT 仓库的 `da0d984`，vendor 作为只读参考。

| 原路径 | 新路径 | 改动 |
| --- | --- | --- |
| 预览源码/`office/index.ts` | `src/remote.ts` | 保留会话授权检查、版本核对、转换调度和错误归类。改用插件级注入及面板调用。 |
| 预览源码/`office/cache.ts` | `src/office/cache.ts` | 保留缓存、代次和并发逻辑，类型改为本地接口。 |
| 预览源码/`office/OfficeBody.tsx` | `src/PreviewPanel.tsx` | 接入 Office 的 PDF 后备路径，转换状态与重试由面板管理。 |
| 预览源码/`office/FontNotice.tsx` | `src/PreviewPanel.tsx` | 用面板内弹层和普通按钮展示字体列表。 |
| 预览源码/`office/locales.ts` | `src/office/locales.ts` | 保留简体中文字体提示和转换错误。 |
| 预览源码/`pdf/pdf.tsx` | `src/pdf/pdf.tsx` | 保留按可见范围加载页面、画布双缓冲和重试，替换插槽及状态仓库，接入段落定位。 |
| 预览源码/`pdf/document.ts` | `src/pdf/document.ts` | 保留画布渲染、像素限额和取消后的清理。 |
| 预览源码/`pdf/text.ts` | `src/pdf/text.ts` | 保留官方文字层、缩放与选择处理，为选择事件加上预览生命周期。 |
| 预览源码/`pdf/runtime.ts` | `src/pdf/runtime.ts` | 保留 Blob 模块 Worker、启动握手、离线资源和清理。 |
| 预览源码/`pdf/assets.ts` | `src/pdf/assets.ts` | 保留 base64 资源查找与解码，修改内联常量名。 |
| 预览源码/`pdf/errors.ts` | `src/pdf/errors.ts` | 保留 Worker 错误类型。 |
| 预览源码/`pdf/locales.ts` | `src/pdf/locales.ts` | 提取简体中文。 |
| 预览源码/`pdf/PdfBody.module.css` | `src/pdf/PdfBody.css` | 用 `bf-pv-` 类名、亮色和同尺寸分页样式。 |
| 预览源码/`zoom/ZoomViewport.tsx` | `src/zoom/ZoomViewport.tsx` | 保留缩放视口、手势与锚点，换用本地缩放控件。 |
| 预览源码/`zoom/types.ts` | `src/zoom/types.ts` | 本地定义缩放标签类型。 |
| 预览源码/`zoom/locales.ts` | `src/zoom/locales.ts` | 提取简体中文。 |
| 预览源码/`zoom/ZoomViewport.module.css` | `src/zoom/ZoomViewport.css` | 使用普通 CSS 和 `bf-pv-` 类名。 |
| 预览源码/`excel/excel.tsx` | `src/excel/ExcelBody.tsx`、`src/excel/workbook.ts` | 保留只读工作簿配置、公式提示和尺寸监听。单独加载 FortuneSheet，提供只读 HTML 后备。 |
| 预览源码/`excel/parse.ts` | `src/excel/parse.ts` | 保留 Worker 通信、结果检查、超时和取消。 |
| 预览源码/`excel/worker.ts` | `src/excel/worker.ts` | 保留表格解析 Worker 入口。 |
| 预览源码/`excel/format.ts` | `src/excel/format.ts` | 保留后缀分派。 |
| 预览源码/`excel/convert.ts` | `src/excel/convert.ts` | 保留格式转换分派。 |
| 预览源码/`excel/model.ts` | `src/excel/model.ts` | 保留单元格格式、初始选择和输出结构。 |
| 预览源码/`excel/delimited.ts` | `src/excel/delimited.ts` | 保留 CSV、TSV 的 Papa Parse 读取和编码处理。 |
| 预览源码/`excel/xls.ts` | `src/excel/xls.ts` | 保留 SheetJS 和旧版字符表。 |
| 预览源码/`excel/xlsx.ts` | `src/excel/xlsx.ts` | 保留 ExcelJS 的值、格式、工作表、合并区域和列宽转换。 |
| 预览源码/`excel/xlsx-archive.ts` | `src/excel/xlsx-archive.ts` | 保留解包、绘图部件屏蔽和不支持特性的检测。 |
| 预览源码/`excel/error.ts` | `src/excel/error.ts` | 保留解析错误类型。 |
| 预览源码/`excel/locales.ts` | `src/excel/locales.ts` | 提取简体中文。 |
| 预览源码/`excel/ExcelBody.module.css` | `src/excel/ExcelBody.css` | 保留只读控件样式和尺寸，改用普通 CSS。 |
| 预览源码/`markdown/MarkdownBody.tsx` | `src/markdown/MarkdownBody.tsx` | 完整字节解码后解析，文件头元数据用原文块展示。 |
| 预览源码/`markdown/frontmatter.ts` | `src/markdown/frontmatter.ts` | 保留 YAML 文件头边界判断。 |
| 原语 Markdown/`parse.ts` | `src/markdown/parse.ts` | 保留 GFM 解析，省略额外数学语法。 |
| 原语 Markdown/`cjkFriendlyStrong.ts` | `src/markdown/cjkFriendlyStrong.ts` | 保留中日韩文本中相邻粗体标记处理。 |
| 原语 Markdown/`windows-path-destinations.ts` | `src/markdown/windows-path-destinations.ts` | 保留 Windows 路径转义识别。 |
| 原语 Markdown/`local-image-syntax.ts` | `src/markdown/local-image-syntax.ts` | 保留带空格的图片路径解析，改用本地后缀识别。 |
| 原语 Markdown/`render.tsx` | `src/markdown/render.tsx` | 保留主要节点、表格、列表、脚注，替换宿主组件和链接处理。 |
| 预览源码/`image/ImageBody.tsx` | `src/image/ImageBody.tsx` | 保留图片 Blob 和缩放，使用原生图片，去除宿主文件拖出及菜单。 |
| 预览源码/`image/pan.ts` | `src/image/pan.ts` | 保留鼠标平移和监听清理。 |
| 预览源码/`image/locales.ts` | `src/image/locales.ts` | 提取简体中文。 |
| 预览源码/`image/ImageBody.module.css` | `src/image/ImageBody.css` | 保留图片布局与尺寸，改用普通 CSS。 |
| 预览源码/`text/TextBody.tsx` | `src/TextBody.tsx` | 按行呈现字节解码后的全文。 |
| 预览源码/`code/CodeBody.tsx` | `src/TextBody.tsx` | 用本地代码区保留行号、折行和复制，省略语法着色。 |
| 预览源码/`html/HtmlBody.tsx` | `src/html/HtmlBody.tsx` | 保留沙盒 iframe 的静态分支。 |
| 预览源码/`html/basic-document.ts` | `src/html/basic-document.ts` | 保留 DOMPurify 净化和静态预览 CSP。 |
| 预览源码/`html/bytes.ts` | `src/html/bytes.ts` | 保留文本字节的编码处理。 |
| `ui-sidebar-documentpreview/tsdown.config.ts` | `build.mjs` | 以 esbuild 内联 Worker、PDF 二进制资源及许可证，生成插件加载器单文件。 |

## 构建与验收

- 在 `plugin/preview` 运行 `npm run build`。生成 `plugin/bidflow/client.js`，大小 **13,353,314 字节**，约 12.73 MiB。沿用 `./client` 导出和发布白名单。离线打包演练得到 4,456,175 字节的压缩包体积。React 由宿主提供，React DOM 按需外置。
- JS 中内联 PDF.js 和 Excel 的 Worker 源码。逐文件核对产物包含 168 个 cMap、14 个标准字体资源、7 个 wasm 目录资源。许可横幅包含 DSH、PDF.js、FortuneSheet、SheetJS、exceljs、fast-xml-parser、Papa Parse 和 fflate。
- Python 单元测试通过 28 项，Host 测试通过 16 项，客户端测试通过 8 项。客户端测试覆盖格式路由、路径和参数、缓存失效与并发、标签和宽度、两份真实文件的段落匹配、插件主路由。
- P2浦发副本的原文为 553 段、6 章，台账 246 条。上海银行副本的原文为 954 段、15 章，台账 497 条。用 Host 读取副本，并以打包后的组件做 React 静态渲染。
- 单独运行本机自带的 LibreOffice Kit 转换实际 Word 副本。P2浦发完整 PDF 为 83 页，PDF.js 找到 U0077 在第 8 页。上海银行完整 PDF 为 129 页，PDF.js 找到 U0024 在第 6 页。两页均经离线画布渲染。另以浦发的真实 U0077 制作中文 CID 字体测试页，PDF.js 离线解析实际调用了 `UniGB-UCS2-H.bcmap`、`Adobe-GB1-UCS2.bcmap` 和标准字体资源。
- 用两套真实废标条款生成 XLSX、CSV 和 TSV 解析用例。工作表名称、合并单元格和列宽从 XLSX 正常读出。上述验证使用临时项目副本。依赖使用预装版本。

## 待桌面验证

- 在 DSH 桌面打开两套项目，在插件页检查 50% 面板、拖拽、刷新、关闭、窄栏和高亮的实际显示。沙箱中 Chrome 无法启动，离线浏览器的权限申请未能通过。已完成的页面渲染为 React 静态渲染，定位与画布验证为 Node 离线执行。
- 检查 DSH 的 `__ModuleLoader__` 是否向插件提供 `react-dom`，分别确认 FortuneSheet 和只读 HTML 后备的实际表现。
- 检查桌面环境是否允许 Blob Worker，加载带中文 cMap 的 PDF 并检查文字层位置。快速切换标签、关闭、刷新以及修改源版本，核对 `officeKit` 的并发、取消和缓存表现。
- 核对“用系统应用打开”是否将原始文件交给系统默认应用，以及已归档项目的绑定会话仍能读取文件。

## 待用户确认

- 确认图未给拖动上下限，当前范围为页面宽度的 25% 至 75%。关闭面板会清空文件标签，重新打开时沿用上次宽度。
- 确认图未单列多文件入口。单份文件直接预览，多份由“招标文件”页的文件名列表选择。
