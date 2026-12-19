# P3-1c 任务：插件页内文件预览（照搬 DSH 官方预览源码），项目页回到插件页面

工作目录 `/Users/ooo/Documents/AIwork/bidflow`。规则同 `plugin/briefs/P3-1-shell.md`（一比一复刻设计稿、只做亮色、不自行发挥、不安装/不改 `~/.dsh`/不启动 DSH、不改 `projects/` 真实数据，测试用副本）。界面文字、注释、NOTES 用简体中文。沙箱无网络：依赖已装好在 `plugin/preview/node_modules`，不要再装包。

## 依据（先读）

1. 用户已确认的交互图：`plugin/design/v2-confirm/08-插件页内预览.html`（照图实现）。
2. 实测与源码核实：`plugin/docs/PREVIEW-PROBE.md`（全部七轮，尤其第六、七轮）。
3. 官方源码（MIT，commit da0d984）：`plugin/preview/vendor/dsh/`——`ui-sidebar-documentpreview/`（整包）与 `ui-primitives/src/client/markdown/`。vendor 目录保持原样只读，改造后的代码放 `plugin/preview/src/`。
4. 撤回“项目放进会话标签”之前的插件代码参考：`plugin/preview/ref/bidflow-before-session-tab/`（P3-2 完成时的状态）。

## 一、撤回会话标签改造，项目页回到插件页面

- 去掉 `conversation.view` 动态注册、自动点“项目”标签、补发首条消息等 P3-1b 逻辑；项目页（进度、原文、① 解读等）回到插件主页面路由，和设计稿一致（无会话标题、标签栏、输入框）。恢复“打开总控会话 ↗”（它打开项目会话，允许跳转）。
- 保留“每个项目有绑定会话”的逻辑（`projectSession`：工作区 + bidflow 预设 + 改名），但只作为读文件的授权：预览时取得/创建会话 id，不打开、不切换、不发消息。
- 以 `ref/bidflow-before-session-tab` 为基础恢复，保留 P3-1b 之后与会话标签无关的修正（如有，NOTES 里列出）。

## 二、预览面板（照确认图）

- 在插件页右侧滑出面板：默认占页面一半宽，左边缘可拖动，宽度记在 localStorage；多文件用面板顶部标签切换，同一文件再点只切换不重复开；右上角 ⚠ 缺失字体（有时才显示，点开列出字体，文案照 DSH：“本次预览无法使用以下字体，预览中的文字和排版可能与原文档不同。”）、↻ 刷新、↗ 用系统应用打开、✕ 关闭。面板打开时左侧项目页宽度不足 900px 走单栏（CSS 容器查询，规则同 P3-1b：章节树收成下拉、段落详情在选中段下方展开）。
- 所有“看原文/在侧栏看 Word 原格式/在 Word 中定位/在侧栏看 Markdown/查看招标文件/补充文件”等入口都改为打开这个面板。文案中的“侧栏”保持设计稿原文。
- “在 Word 中定位”：打开完整原文（不再用单段摘录），在 PDF 文字层里查找该段文字定位到所在页并高亮；找不到时停在第 1 页并在面板提示“未能定位到该段”。

## 三、取数（全部用 DSH 官方接口）

- 客户端按官方写法：`ctx.inject(['remote', 'remote.officeKit', 'remote.workspaceFiles'], scope => …)`；`package.json` 的 `dsh.client.inject` 增加 `@deepseek-ai/dsh-api-gateway`、`@deepseek-ai/dsh-api-remotes`、`@deepseek-ai/dsh-api-workspace-files`。
- 已实测可用（见 PREVIEW-PROBE 第六轮）：
  - `remote.officeKit.render(sessionId, path, 'foreground' | 'background', signal)` → `{ ok, value: { data: PDF 字节, missingFonts, version, generation, ... } }`；
  - `remote.workspaceFiles.readBytes(sessionId, path, {}, signal)` → `{ ok, value: { data, version, absolutePath, eof, offset, bytes } }`；`stat(sessionId, path, signal)`。
  - `path` 相对项目会话的工作区（沿用 Host 现有 `viewPath`/`locateWord`/`firstWord` 的返回路径拼法，去掉单段摘录逻辑）。
- 缓存与并发照官方 `office/cache.ts` 的做法（版本变了就重新转换）。

## 四、各格式渲染（照搬官方，改成不依赖右栏插槽）

| 格式 | 官方源码 | 做法 |
|---|---|---|
| doc/docx/ppt/pptx | `office/*`（后备 PDF 路径）+ `pdf/*` | officeKit 转 PDF → 官方 PDF 渲染 |
| pdf | `pdf/*` | readBytes → 官方 PDF 渲染 |
| xls/xlsx/csv/tsv | `excel/*`（FortuneSheet + SheetJS + exceljs 等） | readBytes → 官方表格查看器 |
| md | `markdown/*` + `ui-primitives/.../markdown/*` | readBytes → 官方 Markdown 渲染（表格、列表、代码块、链接必须有；katex 数学、shiki 高亮、悬浮卡片等如依赖 DSH 内部组件可去掉，NOTES 说明） |
| 图片、纯文本/代码、html | `TextPreview`/`code`/`html` 等 | 照官方对应实现 |

- 去掉对 `@deepseek-ai/*` 的依赖：插槽参数（useTabInfo、useStore、renderSlot、PropsLocale 等）、primitives 组件（Button、FileTypeIcon 等）、store 用我们自己的最小实现替换；CSS Module 改成带 `bf-pv-` 前缀的普通 CSS，样式数值保持官方原样。
- PDF.js 的 worker、cMaps、standard_fonts、wasm 照官方 `tsdown.config.ts` 的方式内联（worker 源码以字符串打包、用 Blob 启动；资源以 base64 内联，不走网络）。中文 PDF 依赖 cMaps，必须带上。保留官方的许可横幅（PDF.js、FortuneSheet、SheetJS、exceljs、fast-xml-parser、papaparse、fflate）。

## 五、打包

- `plugin/preview/build.mjs`（esbuild）：把 `src/` 打成插件可加载的形式。插件客户端由 `window.__ModuleLoader__.load({ id, factory(require) })` 加载，宿主只提供 `require('react')`；`react-dom` 是否可 `require` 未经桌面验证——表格查看器若需要 `react-dom`，用 `require('react-dom')` 外置，取不到时 Excel 降级为只读 HTML 表格（照官方 `excel/parse` 的结果渲染），并在 NOTES 标为待桌面验证。不得再打包一份 React。
- 建议做法：把现有手写的 `plugin/bidflow/client.js` 移到 `plugin/preview/src/client-main.js`（或同等位置），打包输出 `plugin/bidflow/client.js`（单文件，内含 `__ModuleLoader__.load` 包装）。`package.json` 的 `files`/`exports` 相应调整。记录打包后体积。
- `npm run build`（在 `plugin/preview`）一条命令完成；`node --test` 测试针对打包产物或源码均可，但两者都要能跑。

## 测试

- 单元测试：格式路由（扩展名 → 渲染器）、officeKit/readBytes 调用参数与路径拼接、缓存按版本失效、面板标签去重与关闭、定位算法（给定逐页文字，找到段落所在页；用 P2浦发、上海银行真实段落文字做用例）、宽度记忆。
- 用 P2浦发、上海银行真实数据副本渲染项目页（插件页面，不经会话标签）。
- `.venv/bin/python -m unittest discover -s tests` 通过；`plugin/bidflow` 下 `node --test test/host.test.mjs`、`node --test test/client.test.mjs` 分别通过。

## 交付

`plugin/briefs/P3-1c-NOTES.md`：撤回清单、复制并改造了哪些官方文件（逐个列出原路径 → 新路径，改了什么）、各格式与确认图对照、打包体积、待桌面验证项（react-dom、worker、cMaps、officeKit 在插件页的并发）、待用户确认项。
