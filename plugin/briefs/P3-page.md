# P3 任务：设计 A 完整页面（流水线视图）

工作目录 `/Users/ooo/Documents/AIwork/bidflow`。改 `plugin/bidflow/`（页面、Host 方法）和 `bid/`（只读查询类小接口，见第 3 节），补测试。**不要改** `wiki/`、`.dsh/`、`eval/`、`plugin/spike/`、`plugin/design/`、`plugin/docs/`、`projects/` 下已有数据；**不要安装插件、不要改 `~/.dsh`、不要启动 DSH**。中文界面、中文注释。

## 必读

- 设计稿：`plugin/design/mockups.src.html` 里的设计 A —— 函数 `A()`、`taskTable()`、`outputs()`、`growth()`、常量 `PH`（四个阶段及其步骤）、`VIEWS`、`GATES`，以及 `<style>` 里对应的类（`.ph`、`.a-wrap`、`.a-list`、`.a-item`、`.a-detail`、`.phases`、`.phase`、`.stp`、`.a-cols`、`.card`、`.secth`、`.pill`、`.track`、表格样式）。用浏览器打开 `plugin/design/mockups.html`（静态版）对照外观。
- 现状：`plugin/bidflow/`（P2 交付，`plugin/briefs/P2-plugin-NOTES.md`），尤其“审核与桌面验收”与“补测”两节列出的问题。
- 规范：`plugin/briefs/P2-plugin.md` 的“已在用户桌面实测验证过的写法”全部继续遵守；官方 UI 规则见 `/private/tmp/claude-501/s/221998397111/scratchpad/dsh-rc5/packages/preset/agent-preset/skills/dsh-doc/references/{practices,ui-plugin,verification}.md`（只用 `--dsw-alias-*` 主题变量，不 import 宿主客户端包，界面文字走 `ctx.locale`，亮色/暗色都要能看，窄窗口可用）。可参考宿主组件写法：`dsh-rc5/packages/client/ui-primitives/src/*.tsx` 和 `*.module.css`（只能照抄写法和类名改前缀，不能 import）。

## 页面（按设计 A 实现，数据全部来自真实接口）

1. **页头**：“bidflow · 招投标流水线”，右侧“新建项目”。
2. **左列项目列表**：项目名、活跃步骤名、`完成步数/18`、进度条、运行状态小标签（运行中/已停止/出错/完成/未运行）。列表每 5 秒随状态刷新一次，**能发现新增/删除的项目**（修复 P2 问题）。
3. **右侧详情顶栏**：项目名、状态药丸（运行中 · 活跃步骤）、招标文件名 · 更新于（本地时间）；按钮：开始解读（until=views）、继续全流程、停止、Word 预览、打开助手会话。按钮按运行状态启用/禁用。
4. **四阶段卡片**（`PH`：解读 / 组织 / 写作 / 审查与合册）：每步 ✓ 完成 / ● 进行中（可能同时多个）/ ○ 等待；`GATES` 里的人工关口步骤后标“需人工：……”小标签（关口交互本身是 P4，此处只展示）。
5. **左下“进行中的步骤”卡**：有多个活跃步骤时用页签切换（如 逐段标注 / 二次发现 / 台账条目）；表格列：子任务、状态（待领 / 进行中 / 完成 / 已放弃）、耗时（秒）、尝试次数、备注（缺漏数、补问来源）。底部按钮“重试已放弃的子任务”（见第 3 节 `requeue`）。没有活跃步骤时显示最近完成步骤的表。
6. **右下“产出”卡**：解读产出（`out/views/*.md`）列表，点击在页内打开该产出的**表格视图**（自己写一个只处理标题、段落和 Markdown 表格的极简渲染器即可，不引第三方库）；`out/docx/` 有文件时显示“下载”（用文档相对路径的 GET 下载路由，见第 2 节）。
7. **边跑边看**：解读进行中、`views` 还没生成时，“产出”卡显示实时解读结果：
   - 逐段标注：已完成的章、各类型计数（废标 / 资格 / 评分 / 格式 / 商务技术 / 递交 …）；
   - 台账条目：已出的条目数，可展开看前 50 条（类型、依据单元、摘要）；
   - 二次发现：已发现的废标 / 资格条目数，可展开。
8. **右下“一同成长”卡**：本项目训练样本数（`answers/` 下已通过核对的答案数）、方法论待审数（`wiki/_pending/*.md` 数量，排除 `.keep`）。只读。
9. **新建项目**：弹窗输入项目名、选择招标文件 `.docx`，上传后调用 `bid init`，成功后选中新项目。项目名校验（同 Host 现有规则）、重名报错。
10. **时间**：所有时间按本地时区显示（修复 P2 问题；Host 返回 ISO 带时区或毫秒时间戳，页面格式化为 `MM-DD HH:mm`）。工具返回给助手的时间也用本地时间字符串。
11. **Word 预览不再每次新建会话**：每个项目复用一个会话（标题“bidflow · <项目>”，用 `bidflow` 预设）：会话 id 存在 `projects/<项目>/.dsh-session.json`；会话不存在（被删除）时再新建。“打开助手会话”也复用这同一个会话（已有会话时只打开，不再发首条消息）。
12. **刷新策略**：页面可见时每 2 秒取当前项目的 `status`（用 `version` 和运行状态判断是否变化，没变化不重渲染）；列表每 5 秒；`document.hidden` 或切到别的面板时全部暂停，回来立即刷新一次。
13. **空状态与错误**：没有项目、接口出错、引擎超时都要有明确提示，不要白屏；进行中的操作显示忙碌状态。
14. 布局：宽屏两列，窗口窄于 900px 时项目列表收成顶部下拉；阶段卡片可换行。

## Host 与引擎补充

### 2. Host（`plugin/bidflow/host/*`）

- RPC 新方法：`tasks(project, step?)`（任务表）、`partial(project)`（边跑边看汇总）、`views(project)`（产出列表）、`view(project, file)`（读单个 md，只允许 `out/views/` 下的 `.md`）、`growth(project)`、`create(project)`（配合上传）、`requeue(project)`、`session(project)`（取或建复用会话所需信息）。
- 上传：`ctx.connection.fetch.register` 新增 `/api/bidflow/upload`（POST，`requestBody: 'streaming'` 或 `'buffered'`，请求头带项目名与文件名，限制 `.docx`、50MB），写到临时文件后调用 `bin/bid init`，失败清理。
- 下载：`/api/bidflow/download`（GET，查询参数 project、file，只允许 `out/docx/` 下文件），返回文件流与 `Content-Disposition`。
- 工具 `bidflow_status` 等的输出改为本地时间。
- 所有路径参数严格校验，防目录穿越（沿用 P2 的项目名校验）。

### 3. 引擎（`bid/`，只读查询 + 一个重排命令）

- `bin/bid tasks <项目> [--step S] --json`：各步骤子任务（key、状态、attempt、租出/完成时间、耗时秒、缺漏数）。
- `bin/bid partial <项目> --json`：已合并的标注按类型计数与已完成章列表、台账条目（来自状态里的结果）、二次发现条目；只读，不改状态。
- `bin/bid requeue <项目> [--step S] --json`：把 `gave_up` 的子任务重新放回待领（attempt 重置为 1，记 `requeued` 事件），返回数量。
- 单元测试覆盖以上命令。

## 测试与交付

- Node：扩展 `plugin/bidflow/test/host.test.mjs`（新 RPC、上传、下载、路径穿越拒绝、会话复用文件读写、本地时间格式）；页面逻辑里可抽出的纯函数（时间格式化、Markdown 表格渲染、状态差异判断）单独测试。
- Python：`.venv/bin/python -m unittest discover -s tests`。
- 交付说明 `plugin/briefs/P3-page-NOTES.md`：页面结构、新接口、与设计稿的差异及原因、测试结果、需要在真实客户端检查的点（亮/暗主题、窄窗口、上传、下载、边跑边看）。
