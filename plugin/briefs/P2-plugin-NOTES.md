# P2 插件交付说明

## 文件清单

| 路径 | 用途 |
| --- | --- |
| `plugin/bidflow/package.json`、`cordis.patch.yml` | DSH 0.2.2-rc.5 插件包、Host 配置与 `bidflow` 助手预设 |
| `plugin/bidflow/index.js` | 注册共享 Host 服务和页面 HTTP 接口 |
| `plugin/bidflow/host/projects.js` | 配置校验、项目查询、引擎子进程与交卷临时文件 |
| `plugin/bidflow/host/scheduler.js`、`host/model.js` | 项目轮询调度、全局并发、预热、模型流与取消清理 |
| `plugin/bidflow/host/tools.js` | 四个对话工具，复用页面所用的 Host 方法 |
| `plugin/bidflow/client.js` | 左侧入口、主区页面、可见时刷新、助手会话与 Word 预览 |
| `plugin/bidflow/locale/{zh,en}.json`、`icon.svg`、`docs/DETAIL.md` | 插件元数据、原创图标和中文功能说明 |
| `bid/{project,cli,engine}.py` | 测试项目根目录覆盖、阶段领题限制与租题释放 |
| `plugin/bidflow/test/host.test.mjs`、`tests/test_engine.py` | 假 DSH 宿主配合真实引擎的集成测试、引擎单元测试 |

## 配置

默认值同时写在 `cordis.patch.yml` 的 `bidflow` 行与 Host 配置解析中。

| 配置项 | 默认值 | 行为 |
| --- | --- | --- |
| `repoRoot` | `/Users/ooo/Documents/AIwork/bidflow` | 仓库绝对路径，用于定位 `bin/bid`、项目目录和助手技能 |
| `concurrency` | `4` | 所有项目共用的并发上限 |
| `provider`、`model` | 空字符串 | 分别跟随 DSH 的 `agentDefaultModel.currentSelection()`，可显式指定。按第三版方案，启动运行时要求选定 `qwen` 本地通道和具体模型 |
| `reasoningEffort` | `follow` | 跟随当前模型选择。当前未设置时，准备调用时省略该字段。支持显式填写 `off`、`low`、`high`、`xhigh` |
| `timeoutMs` | `1800000` | 每次模型请求超时，默认 30 分钟 |
| `engineTimeoutMs` | `120000` | 每次 `bin/bid` 子进程超时，默认 2 分钟 |

`BIDFLOW_PROJECTS` 可覆盖项目目录。测试均使用临时目录。页面的 `config` 返回当前生效选择，新运行在启动时读取并沿用该选择。

## 调度行为

- 每个项目同时只有一个运行。重复启动返回当前运行，停止清理完成后可以续跑。调度器按项目轮流分配空位，每轮领一道题。题目交卷或释放后立即尝试填补空位。
- `lease --until views` 使用引擎已有的步骤依赖限制，到生成解读产出即结束。`until: null` 或工具的 `all` 处理全流程。若当前仅剩外部租题，每两秒再次领题。
- 同一运行首次遇到某个全文哈希时，先发一次只含全文、输出预算为 1 的预热请求。同哈希的共享题等待这一预热完成，再以全文和题目两条消息请求模型。每题使用引擎提供的 `max_tokens`，以临时文件提交模型文本，并记录模型调用实耗秒数。重试等待与预热时间不计入每题秒数。
- 模型请求失败后间隔三秒重试一次。仍失败时记录项目错误，取消该项目其余调用并释放未交卷租题。主动停止或卸载也会取消调用，等待已发出的引擎变更结束并释放租题。`release` 对已处于待领或终结状态的题直接返回原状态。
- Host 内存保存项目运行状态、开始时间、在跑题数、清理进度、最近错误和最多 20 条完成记录。记录包含任务键、秒数及是否为引擎补问。项目步骤、答案和事件由引擎持久化。沿用 P1 的状态及租约语义，首次查询旧格式项目时引擎会保存状态迁移。租题按任务键识别，遇到子进程异常退出且未返回租题键时，遗留租约仍由引擎的过期机制回收。

## 页面 API

页面通过相对地址 `api/bidflow/rpc` 向 Host 的 `POST /api/bidflow/rpc` 发送 `{method, payload}`。成功时返回 `{ok: true, value}`，失败时返回 `{ok: false, error: {code, message}}`。登录和来源校验由 DSH 连接服务负责。

| 方法 | 参数 | 返回值 |
| --- | --- | --- |
| `listProjects` | 无 | 仓库目录、预览会话目录、项目名、活跃步骤、完成步数、总步数、`version` 和运行状态 |
| `status` | `project` | 该项目的完整步骤表、`version`、项目完成标记和 Host 运行详情 |
| `runs` | 无 | 各项目的运行状态，包括从未启动的 `idle` 项目 |
| `start` | `project`、`until` | 启动后的运行状态。范围可为 `views`、`null` 或 `all` |
| `stop` | `project` | 等待清理完成后返回运行状态 |
| `firstWord` | `project` | 第一份有效 Word 原文的资源路径分段。无原文时返回 `null` |
| `config` | 无 | `provider`、`model`、`effort`、`concurrency` |

页面可见时每两秒刷新选中项目的状态及全部运行，项目列表和模型配置每十秒刷新。选中项目的列表行也随着其状态更新。切换主面板或隐藏页面会暂停请求。对话工具 `bidflow_projects`、`bidflow_status`、`bidflow_start`、`bidflow_stop` 调用同一组 Host 方法。

## 官方依据

以下路径相对于简报指定的 DSH 0.2.2-rc.5 源码目录。

- `docs/user/develop/basic/{index,publish,config,tool}.md` 说明插件生命周期、包清单、配置与工具约定。
- `packages/preset/agent-preset/skills/dsh-doc/references/{plugin-development,host-plugin,ui-plugin,practices,user-actions,compositions}.md` 与 `packages/preset/agent-preset/skills/dsh-doc/templates/decoration/` 说明插件包、客户端槽位、工具共用与预设拼装。源码中没有简报列出的 `references/dsh-version.md`，版本由源码根 `package.json` 确认。
- `packages/client/ui-schedule/src/client/index.ts` 及 `packages/client/ui-layout/src/client/{service.ts,AppFrame.tsx}` 提供左侧入口、主区挂载与活动面板的实现依据。
- `packages/llm/llm/src/{index,types}.ts` 和 `packages/core/agent-default-model/README.md` 定义准备调用、流式分块及当前默认模型选择。
- 仓库内 `plugin/spike/{index.js,client.js,cordis.patch.yml,host/llm-selftest.js,host/tools.js}` 提供桌面已验证的 Fetch 注册、原始工具定义、模型调用、会话与 Word 预览写法。

## 测试结果

- `node --test plugin/bidflow/test/*.test.mjs` 通过 5 项。临时验证浦发项目从 Word 跑到 `views`，生成 10 份解读视图，目录步骤仍等待。另核对全局上限、双项目轮转、补位、主动停止、卸载清理、模型重试、推理强度跟随与覆盖、外部租题等待，以及 RPC 和工具一致性。
- `PYTHONDONTWRITEBYTECODE=1 .venv/bin/python -m unittest discover -s tests` 通过 12 项，包含原有 10 项。
- JavaScript 和测试文件的 `node --check` 通过。已解析包清单、语言文件、SVG 和含 `!!js` 的 YAML。打包清单预检包含 13 个文件。
- 对简报列出的受保护目录做了前后内容摘要比对，共 1377 个文件一致。

## 真实客户端验收

安装、启动和桌面验收由审核方执行。本次测试覆盖引擎与假宿主集成。桌面验收应检查插件详情、图标、左侧入口和主题样式，验证切换面板及隐藏窗口时轮询暂停，打开助手时选用 `bidflow` 预设并发送“查看 <项目> 的进度”，以及 Word 原文在会话右栏打开。用临时项目和真实 `qwen` 通道从页面启动解读，核对全文预热、推理强度、运行进度和停止释放，再用助手工具核对同一份进度。

## 审核与桌面验收（Claude，2026-12-11）

审核：Host 端写法与桌面实测验证一致（不 import 宿主包、fetch 路由、`prepareCall` + `call.stream` 不夹带额外调用配置）；调度器只接受 `qwen` 通道，落实“只用本地模型”。Node 5 项（`node --test test/host.test.mjs`）、Python 12 项测试通过。审核未改代码。

桌面验收（DSH 0.2.2-rc.5，`dsh plugin --profile desktop` 移除验证插件、安装 `plugin/bidflow`）：
- 左侧入口、主区页面、项目列表、生效模型配置（qwen / 本地 Qwen4，推理强度未设置，并发 4）显示正常。
- 新建测试项目 `P2浦发`，页面点“开始解读”：调度器经官方 `ctx.llm` 派题，标注与二次发现并行；页面每 2 秒刷新运行状态与各步骤计数；跑到“生成解读产出”自动停止，10 份解读产出生成。

| 步骤 | 子任务 | 墙钟（秒） | 单题中位（秒） | 补问 |
|---|---|---|---|---|
| 章节角色 | 1 | 20 | 19 | 0 |
| 逐段标注 | 31 | 331 | 17 | 0 |
| 项目概况 | 1 | 22 | 22 | 0 |
| 台账条目 | 11 | 384 | 39 | 2 |
| 二次发现 | 6 | 140 | 53 | 0 |
| **合计** | 50 | **422** | | 2 |

- 比 `bid run` 直连本地接口（275 秒）慢约 50%。同一时间用户的 DSH 里另有会话在用同一个本地模型（运行期间出现了“查看 P2浦发 项目进度”助手会话），本地 GPU 被分走一部分；DSH 适配层本身的开销尚未单独测量。待空闲时复测。
- 注意：页面读取项目列表时，旧格式项目（上海银行、嘉兴、浦发、验证浦发）的 `state.json` 会按 P1 设计自动迁移为新格式；迁移前的备份在 `/private/tmp/claude-501/s/221998397111/scratchpad/pre-p2/projects/`。

补测（2026-12-11，新建测试项目 测A浦发、测B上海）：

| 项 | 结果 |
|---|---|
| 两个项目同时运行 | 通过。页面上先后启动两个项目，每秒采样 120 次：两项目合计在跑题数最大 4（全局上限），103 次为 4；114 次两边同时有题，轮流分配生效 |
| 停止（页面） | 通过。停止测B：已租题归零，停止前 1 秒刚交卷的题正常入账，在跑的题记 `released` 放回；测A 立即占满 4 个空位、不受影响。再停止测A：4 道在跑题全部放回 |
| Word 预览 | 通过。右侧栏渲染出招标原文封面。每次预览会新建一个空白会话（右侧栏挂在会话上），P3 需改进 |
| 助手会话 | 通过。运行期间询问进度，助手调用工具准确报出各步骤计数与在跑题数；对话中要求“启动测B上海解读后立即停止”，助手依次调用启动、停止工具，事件里 4 道题领出后 1 秒内全部放回 |

发现的问题（留给 P3）：
- 项目列表不会自动刷新：命令行新建的项目要离开页面再回来才出现。
- 运行状态里的开始时间是 UTC（助手照读成“2026-12-10 23:55”，本地为 12-11 07:55），应返回本地时间或带时区。
- Word 预览每次新建空白会话。
