# P3-1b 任务：项目即会话（项目页放进项目会话的“项目”标签，看原文用 DSH 右栏）

工作目录 `/Users/ooo/Documents/AIwork/bidflow`。只改 `plugin/bidflow/`（必要时 `bid/` 的小改动要说明）。规则同 `plugin/briefs/P3-1-shell.md`：一比一复刻设计稿、只做亮色、不自行发挥、不安装、不改 `~/.dsh`、不启动 DSH、不改 `projects/` 下真实数据（测试用副本）。界面文字、注释、NOTES 用简体中文。

## 依据

- 用户已确认的交互图：`plugin/design/v2-confirm/07-项目即会话.html`（照图实现）。
- 已实测的 DSH 接口与限制：`plugin/docs/PREVIEW-PROBE.md`（四轮实测，务必先读）。
- 现有页面：`plugin/bidflow/client.js`（项目页：进度、原文、① 解读等）。设计稿仍是 `plugin/design/v2/*.dc.html`。

## 要做的事

1. **项目页改为会话标签**
   - 在插槽 `conversation.view` 注册标签 `id: 'bidflow-project'`，`label: () => '项目'`。组件参数里有 `sessionId`。
   - **只在项目会话出现**：订阅 `ctx.sidebarRight.mounted`（有 `getSnapshot`/`subscribe`），前台会话是某个 bidflow 项目的绑定会话时调用 `ctx.slots.register(...)` 注册，切到非项目会话时调用其返回的注销函数。插件卸载时注销并取消订阅。项目会话名单来自 Host（各项目 `.dsh-session.json`），客户端缓存并在新建项目、绑定会话后刷新。注意：注册选项 hidden/when/visible 等都不生效，`label` 不会按会话重算，只能用动态注册（见 PREVIEW-PROBE 第四轮）。
   - 标签内渲染现有项目页（项目头部、流程导航、进度/原文/各关口页面），项目由 `sessionId → 项目` 映射得到；页内导航（进度、原文、① 解读…）在标签内部切换，不再走插件主页面路由。
   - 去掉项目头部的“打开总控会话 ↗”按钮（总控对话就是同会话的“对话”标签）。其余按钮保留。

2. **进入方式**
   - 插件主页面（左侧 bidflow 入口：总览、新建项目、企业资料库、方法论知识库、一同成长等）保持不变。
   - 总览/表格/待你处理里点项目名、“去确认解读”“继续”等，改为：取得或创建该项目的绑定会话（复用现有 `projectSession` 逻辑：工作区 + bidflow 预设 + 会话改名为项目名），`ctx.uiWorkspace.openSession(id)` 打开，并把该会话的项目标签定位到目标页面（如 interpret、source 指定段落）。目标页面通过客户端内存里的“待打开页面”传给标签组件。
   - **切到“项目”标签**：DSH 没有切换会话标签的公开接口（新会话默认停在“对话”，DSH 按会话记住上次选中的标签）。打开会话后，在标签栏里找到文字为“项目”的标签元素并触发点击（与用户手点等价）；找不到则不处理、不报错。把这段做成一个小函数，集中放、写明原因。
   - **空会话**：会话没有消息时 DSH 只显示欢迎页、没有标签栏。新建项目创建绑定会话后，用 `session.prompt` 发一条首条消息：“项目「{项目名}」已创建，招标文件：{文件名}。请简要说明当前进度。”（bidflow 助手会调用状态工具回答）。已有项目的绑定会话若仍为空（如 P2浦发 的 `session-2723b472-…`），首次从插件打开时补发同一条首条消息。是否已发过记在项目的 `.dsh-session.json`（如 `seeded: true`），不要重复发。

3. **看原文统一用 DSH 右栏**
   - 项目标签内所有“看原文/在侧栏看 Word 原格式/在 Word 中定位/在侧栏看 Markdown/查看招标文件”等，直接 `ctx.sidebarRight.openResource('dsh-resource://file/session/<当前会话id>/<相对工作区的路径>', { destination: 'sidebar' })`。当前会话就是前台会话，不需要再切会话、不需要等待右栏挂载的绕路逻辑。路径沿用 Host 现有 `viewPath`/`locateWord`/`firstWord` 返回值（相对会话工作区）。
   - 不再显示任何“DSH 官方右栏”字样。

4. **右栏打开时的版式（照确认图第 3 张）**
   - 用 CSS 容器查询实现（标签根节点 `container-type: inline-size`），宽度 < 900px 时：招标原文页章节树收成顶部“章节：xxx ▾”下拉，右侧段落详情改为在选中段落下方展开一行（进入台账、修正标注、指定写进章节…）；其他三栏页面同理改单栏。宽度恢复后回到设计稿版式。
   - 实测已知：在会话标签组件里用 `useLayoutEffect` + `ResizeObserver` + `ref` 的组合时组件渲染成空白，不要用这组写法测宽度；版式切换只用 CSS。其他 hook（useState/useEffect）照常可用，但请在测试里覆盖该组件能正常渲染。

5. **不属于项目的页面**（企业资料库、方法论知识库、一同成长）本批不改，只在 NOTES 里记下后续方案：用一个“bidflow 资料”专用会话承载右栏。

## 测试

- Node 单元测试：动态注册/注销（假 `mounted` 源切换会话 → 注册与注销各一次）；sessionId→项目映射；首条消息只发一次；openResource 地址拼接；“点项目标签”函数在找不到元素时安静返回；项目页在标签内用 P2浦发、上海银行真实数据（副本）渲染出内容。
- Python 测试保持通过：`.venv/bin/python -m unittest discover -s tests`。
- Node：`node --test test/host.test.mjs`、`node --test test/client.test.mjs` 分别运行。

## 交付

`plugin/briefs/P3-1b-NOTES.md`：改动清单、与确认图逐项对照、仍需审核方在桌面验证的点、待用户确认项。
