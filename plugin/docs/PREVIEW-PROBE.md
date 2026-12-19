# 官方文件展示接口实测（2026-12-11，DSH 桌面 0.2.2-rc.5）

用临时探测插件在桌面客户端插件页面实测，结论如下（探测插件已卸载，代码存于会话临时目录）。

| 试的什么 | 结果 |
| --- | --- |
| 插件页上 `sidebarRight.openResource(文件地址, {destination:'sidebar'})` | 报错 `sidebarRight: no session surface is mounted`。`require()` 取 `mounted` 会话，插件页为 `undefined` |
| 插件页上 `layout.openRightbar()` 后再打开 | 右栏不出现，`mounted` 仍为空，同样报错 |
| `openResourceIn(会话id, 地址)` | 只把标签放进该会话的右栏布局，不在插件页显示 |
| 文件地址 | 只有 `dsh-resource://file/session/<会话id>/<路径>` 被认领；`file/workspace/...` 报 no registered tab type |
| 右栏标签类型 | guide、text、browser、terminal、files、subagentchat、session-inspector-log、plan、changes-review、scheduleTask；docx 与 md 都由 `@deepseek-ai/dsh-client-ui-sidebar-documentpreview` 的 `text` 类型（`canOpen` 要求 scope 为 session）打开 |
| 把官方预览组件（插槽 `sidebar.right.pane.tab` 中的 `TextPreview`）嵌进插件页 | 渲染失败：`useTabInfo is not a function`，组件依赖右栏内部的标签上下文与注入钩子，不能单独使用 |
| 官方预览取数方式 | 记录请求：`workspaceFiles/stat` + `workspaceFiles/readBytes`（按会话范围读原始字节），之后在浏览器端分页渲染，未见转换服务请求 |

结论：官方没有可在插件页使用的文件展示入口；右栏与预览组件都绑定会话界面。要“在原页面右侧打开”，只能由插件在自己页面内渲染，做法与官方一致：读原始字节，在页面里分页渲染。

## DSH 插件社区的做法（2026-12-11 查阅 README）

| 插件 | 显示位置 | 格式与渲染 | 要会话 |
| --- | --- | --- | --- |
| dsh-file-viewer（MIT） | 会话视图里的标签页 | 图片、PDF（PDF.js）、CSV、文本、代码、Markdown（DOMPurify 净化）、JSON、YAML；无 docx/xlsx | 是 |
| dsh-file-explorer（MIT） | 会话视图“Files”标签，左树右预览 | Markdown、JSON、代码、图片、文本；无 PDF/Office | 是 |
| dsh-web-enhanced（MIT） | 会话视图“Workspace”标签 | 含 docx/xlsx：宿主端解包转成有限的结构块，React 渲染（保真度低：无样式、无图片、只读首个工作表）；HTML 用 sandbox iframe | 是 |
| dsh-workbench-plugin（MIT） | 官方右栏放文件树，文件在中间编辑区打开 | 图片、csv/tsv/xlsx（UTF-8 失败再试 GB18030）、Markdown；无 docx/pdf | 是 |
| dsh-reading-pad（Apache-2.0） | 官方右栏自定义标签（`ctx.sidebarRightTabs.register`） | 自写 Markdown 子集，非文件预览 | 是 |
| dsh-openpencil（MIT） | 插件自建的右侧可调宽工作台 | 只针对 .op 设计稿 | 是 |

结论：社区没有在插件独立页面里看文件的现成方案，也没有带分页的 Word 预览；都挂在会话视图里。可借鉴：按类型分派渲染器并各自兜错、按字节范围读取大文件、Markdown 净化、HTML 用 sandbox iframe、CSV 编码回退、自建右侧可调宽工作台（openpencil）。

## 方案实测：项目页放在项目会话的标签里（2026-12-11）

- 插槽 `conversation.view` 可供插件注册会话标签，官方“对话”“轨迹”就是用它注册的（选项 `{id, order, label}`；组件收到 `sessionId` 等）。
- 注册测试标签“项目(测试)”后，有对话记录的会话顶部显示 `对话 | 轨迹 | 项目(测试)`；在该标签里 `sidebarRight.mounted` 就是当前会话。
- 在标签内调用 `sidebarRight.openResource(...)`，官方右栏在页面右侧打开，标签页本身不切换、不跳走。测试会话的工作区不是该项目目录，所以右栏显示“文件不存在”；路径对上即可显示（此前 P2浦发 绑定会话中官方右栏已正常渲染该 docx）。
- 待确认：空白会话（还没有消息）显示欢迎页、不出标签栏；会话标签里底部仍有官方输入框。

## 第二轮实测：项目标签 + 官方右栏（2026-12-11）

| 项目 | 结果 |
| --- | --- |
| 标签内右栏打开 Word（P2浦发 招标文件，路径 `projects/P2浦发/source/...`） | 通过：右栏直接显示封面，页面不跳走 |
| 标签可用宽度（右栏打开，窗口 1920 宽） | 457 px。标签内容区本身不够宽，招标原文三栏布局需要收起右侧详情或改为两栏 |
| 标签顺序 `order: -1` | 打开会话后直接显示“项目”标签；但该会话上次停在该标签，DSH 可能记住了选择，待在未点过的会话上再确认 |
| 空白会话的标签栏 | 未测（需新建会话，会在用户会话列表里留下记录，待用户同意） |

注意：探测代码曾出现“标签内容空白”，原因是我加的 `useRef`/`useLayoutEffect`/`ResizeObserver` 组合导致组件渲染失败；去掉 hook、改为点击时用 DOM 读宽度后恢复正常。正式代码不要在插槽组件里用这组 hook。

## 第三轮实测：在插件页直接调用官方预览组件（2026-12-11）

- 官方预览外层组件 `TextPreview` 需要的参数：`useTabInfo`、`useResource`、`useStore`、`useDocumentPreviews`、`loadPage`/`reloadPages`/`loadAll`/`reloadAll`、`prepareRenderer`、`renderSlot`、`renderFactorySlot`、`addResource`/`setResources`、`useContextMenu`、`sessionId`、`t`。
- 其中 `inject(sessionId, actions)` 只提供加载类方法与 `documentPreviews` 数据源；`useTabInfo`、`useStore`、`renderSlot` 等由插槽框架在内部按“会话范围 + 标签”生成。
- 真正的格式渲染器在子插槽 `sidebar.right.tab.document`（keyed，scope=session）：text、markdown、html、image、pdf、excel、office、code，各为独立组件，靠外层用 `renderSlot` 按文件类型挑选。
- 插槽框架 `renderSlot` 源码：插件层只能渲染 `root`，“child slots render through the component props face”。没有公开方式让插件在自己页面渲染这些子插槽。
- 结论：要在插件页用官方渲染器，只能自己模拟插槽框架的内部上下文（标签信息、按会话的状态仓库、子插槽渲染），属于未公开内部实现，DSH 升级易坏。不建议。

## 第四轮实测：会话标签的显示与选中（2026-12-11）

| 项目 | 结果 |
| --- | --- |
| 注册选项 `hidden`/`when`/`visible`/`available`/`enabled`/`disabled` | 都不生效，标签仍显示 |
| `label` 返回空字符串 | 注册时为空则不显示；但 `label` 不带参数、切换会话不重算，不能按会话隐藏 |
| `inject` 抛错或返回 undefined | 不影响显示 |
| 按前台会话动态注册/注销（订阅 `sidebarRight.mounted`，是项目会话就 `ctx.slots.register`，否则调用返回的注销函数） | 通过：只在指定会话出现，切走消失、切回出现 |
| 空白会话（无消息） | 只显示欢迎页，无标签栏，即使标签已注册 |
| 默认选中 | 新打开的会话停在“对话”（固定第一）；`order` 不能排到它前面。DSH 按会话记住上次选中的标签 |
| 切换标签的接口 | 未找到：`uiWorkspace.openSession(target)` 只选会话；`uiConversation.views` 是标签定义登记表；会话列表视图接口只管分组排序 |
| 会话写入首条记录 | 无“不调模型写记录”的公开方法；可用 `session.prompt` 发首条消息 |

## 第五轮实测：插件主页面能否用官方渲染器（2026-12-11）

- 插件主页面（插槽 `main`）的 spec 是 `{"kind":"keyed","scope":"root"}`，组件拿到的参数：useContextMenu、useSessions、useSessionStatus、usePanelInfo、useWorkspaces、useResource、useRemoteAccess、useSessionRetainInfo、useSessionAccess、useWorkspaceAccess、renderFactorySlot、t。没有 `renderSlot`，也不是会话范围。
- 官方各格式渲染器在会话范围的子插槽里，文件地址也只认会话范围；插件主页面拿不到渲染它们的入口。结论：不绑定会话、只在插件页用官方渲染，通过公开接口做不到。

## 第六轮实测：官方源码与插件页内预览（2026-12-11）

- 官方仓库公开（github.com/deepseek-ai/deepseek-harness，MIT），commit da0d984（2026-12-05）。预览包 `packages/client/ui-sidebar-documentpreview` 源码 6.6k 行。
- 官方 Word 预览链路：`remote.officeKit.render(sessionId, 路径, 'foreground')` 由宿主把 doc/docx/ppt/pptx/xls/xlsx 转成 PDF 字节，再用 pdfjs-dist（Apache-2.0）分页显示。Markdown 用 ui-primitives 的 `MarkdownText`（micromark + mdast-util-gfm + katex）。
- 插件页面（不打开会话）按官方写法 `ctx.inject(['remote','remote.officeKit','remote.workspaceFiles'], scope => …)`，并在 package.json `dsh.client.inject` 加 `@deepseek-ai/dsh-api-gateway`、`@deepseek-ai/dsh-api-remotes`、`@deepseek-ai/dsh-api-workspace-files`：
  - `workspaceFiles.readBytes(项目会话id, 'projects/P2浦发/out/views/06-废标条款.md', {})` 成功；
  - `officeKit.render(项目会话id, 招标文件路径, 'foreground')` 成功，返回 PDF 1,047,112 字节，含 `missingFonts`（仿宋_GB2312、宋体、黑体、仿宋、楷体_GB2312、Cambria）、`version`、`generation`；优先级只接受 'foreground' / 'background'。
  - 会话 id 只是工作区授权，不需要会话在前台。
- PDF 字节转 Blob URL 放进插件页 `<iframe>`/`<embed>`：Chromium 自带 PDF 查看器正常显示（83 页，缩略图、翻页、缩放、下载、打印）；`#page=N` 生效，`#search=` 不生效。
- 官方 `@deepseek-ai/dsh-client-ui-primitives` 不能被第三方插件 `require`（加进 inject 也不行）。
- 段落定位：宿主有 pypdfium2，可逐页抽转换后 PDF 的文字，匹配段落得页码，再用 `#page=N`。

## 第七轮：对照源码核实右栏 Word 的实际显示方式（2026-12-11）

- 源码 `ui-sidebar-documentpreview/src/client/office/OfficeBody.tsx`：docx/xlsx/pptx 先渲染插槽 `sidebar.right.tab.document.office.native`（原生显示，由实验包 `client-ui-office-frame-forwarding` 提供，需在插件页启用“Office 只读预览”，用 video 承载画面）；没有注册或失败时走后备 `officeFallback()`：xls/xlsx → `office.spreadsheet`（浏览器表格，读原始字节），其他 → `office.pdf`（`officeKit.render` 转 PDF 后由 PdfBody 用 pdfjs-dist 渲染）。
- 客户端 desktop 配置（cordis.yml、cordis.patch.yml、node_modules）无 office/frame-forwarding 条目。
- 运行时（测B上海 会话，右栏打开招标 docx）：`office.native` 注册数 0，`office.pdf` 注册数 1（key `@deepseek-ai/dsh-client-ui-sidebar-documentpreview/office`），`office.spreadsheet` 当时注册数 0。右栏 DOM 是 `canvas`（487×688，类名 `*_canvas`，父级 `*_surface`），无 video，对应源码 `pdf/pdf.tsx:205` 的 `<canvas className={css.canvas}>` 与 `PdfBody.module.css` 的 `.surface/.canvas`。
- 结论：本机右栏的 Word 是官方 officeKit 转出的 PDF，由官方 PdfBody（pdfjs-dist 6.3.289）逐页画在 canvas 上。

## 第八轮：插件可用的 React 模块（2026-12-11）

- 插件 `factory(require)` 中：`react`（18.3.1-next-f1338f8080-20240426）、`react-dom`（含 createPortal、createRoot、flushSync）、`react-dom/client`、`react/jsx-runtime` 均可 `require`；`react-dom/server` 不可用。
- 官方预览源码按 React 19 编写，复制改造时注意 React 18 兼容（如 `use`、ref 作为普通 prop 等 19 才有的写法）。

## 插件页内预览验收（2026-12-11，P3-1c 后）

- Markdown（P2浦发 01-项目概况.md）、Word（P2浦发 招标文件，“在 Word 中定位”跳到第 8 页并高亮 U0077）、PDF（资料库《2024年度财务报表（测试样例）》）、Excel（《商机线索相关库表数据字典.xlsx》，7 个工作表）均在插件页右侧面板正常显示，不进会话。
- 预览右上角按用户要求只保留 ↻ 刷新、✕ 关闭（去掉 ⚠ 缺失字体、↗ 用系统应用打开）；读取/转换失败时仍提供“用系统应用打开”。
- Markdown 表格补回官方 MarkdownText.module.css 的列宽规则（单元格最小 100px、最大 min(30vw,320px)，少于 4 列铺满、宽表横向滚动）。
- 已知限制（与 DSH 官方一致）：XML 带命名空间前缀（如 `<x:workbook>`，.NET Open XML SDK 生成）的 xlsx，exceljs 读不出，提示“无法打开此表格”；DSH 官方右栏打开同一文件提示相同。本机 dshwork 8 份 xlsx 中 2 份属于此类，1 份本身不是有效 zip。
