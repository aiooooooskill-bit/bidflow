# F15：项目列表批量读取，首页和知识库页提速

工作目录 `/Users/ooo/Documents/AIwork/bidflow`。

## 背景

项目多时，首页和知识库页首次加载很慢。2026-12-19 在测试副本 `tests/.dsh-web/workspace/`（63 个项目）上实测：

| 测量项 | 耗时 |
|---|---|
| `bin/bid status --json --read-only -- <项目>`，单个项目 | 约 0.15 秒，其中约 0.12 秒是 Python 导入 |
| 63 个项目逐个跑一遍 | 9.48 秒 |
| 原型：一个新进程内读完 63 个项目的 `status_json(read_only=True)` 和 `lots.json` 截止时间 | **0.09 秒**（冷启动 0.14 秒），输出 87KB |
| `bid wiki snapshot` | 约 0.15 秒 |

**原因**：

- `index.js` 的 `service.listProjects` 用 `for` 循环，对每个项目串行执行一次 `engine.status`，也就是启动一次 `bin/bid status` 子进程。
- 首页每 5 秒轮询 `statistics`，它内部调用 `listProjects`。分页只在前端做，后端每次都要算全部项目。
- 知识库页每 3 秒用 `Promise.all` 同时请求 `wiki snapshot` 和 `listProjects`，整页要等 `listProjects`。改完后 `listProjects`（约 0.09 秒）比知识库快照（约 0.15 秒）还快，所以知识库页**不需要**单独调整前端。
- 首页"待你处理"对每个停在关口 ④ 的项目，每 5 秒单独请求一次完整的 `status` RPC（`otherIds` 轮询），每次启动 `status` 和 `details` 两个子进程，但只用到 `details.holes`。在同一进程里算一个项目的 `holes` 只要 0.008 秒。

**用户已定的决定**：

- 用批量命令方案，不引入 SQLite，状态仍存在 `state.json` 和 `meta.json`。规模预计每年一百多个项目，按每个项目约 1.3KB 输出算，500 个项目约 0.7MB，在 Node 的 16MB `maxBuffer` 以内。
- 不保留兼容：删掉逐个调用的旧路径，不留 fallback。

**经实测排除、本片不做**：

- 知识库页先渲染、项目列表单独请求：有了 A 之后没有收益。
- 项目页 `status` RPC 合并成一个子进程：两个子进程本来就是并行的，实测只省约 10 毫秒。
- 引擎启动轻量化（`flow.py` 按名称延迟解析）：真实运行日志里共 4095 道题，模型耗时中位数 15.9 秒，每道题额外的 `lease` 和 `submit` 进程开销约 0.28 秒，只占 1.7%。

## 要做的

### A. Python：新增 `bid list --json`

1. 新命令 `bid list --json`，不带项目名参数。在**一个进程内**遍历全部项目，返回 `{ "projects": [...] }`。
2. 项目集合的判定沿用现有规则：目录不以点开头、不是符号链接，并且有 `state.json` 或 `source/`。`growth.project_names()` 已经实现了这条规则，复用它（必要时移到 `project.py`），不要再另写一份。按名称排序。
3. 每个项目一项：
   - 成功时：`{ "name", "status": <与 status_json(name, read_only=True) 完全相同的结构>, "creation_deadline": <见第 4 条> }`；
   - 单个项目出错时：`{ "name", "error": "<可读原因>" }`。一个坏项目不能拖垮整个列表。遍历过程中项目被删除时直接跳过，对应原来 `project-not-found` 时 `continue` 的行为。
4. `creation_deadline`：把 Node 侧 `files.creationDeadline` 的读取逻辑搬到 Python。读 `lots.json` 的 `recognition.deadline.time`；子项目（`meta.parent`）读父项目的 `lots.json`，并按 `files.js` 里 `inputRoot` 的规则校验父子关系（父项目 `meta.children[meta.lot] === 子项目名`）；读不到时为 `null`。**Python 只负责读出值，什么时候用它兜底仍由 Node 现有的条件决定**（`!fields.deadline && facts 步骤未完成`），这样判断逻辑只有一份。
5. 关口 ④ 的项目（`status.gate == 4`）额外返回 `holes`，结构和 `project_details` 里的 `holes` 一致（包括按 `count` 降序排序）。把那段计算抽成一个函数，`project_details` 和 `list` 共用，不要复制。其他项目不算 `holes`。
6. 读取不加锁，和 `status --read-only` 现在的行为一致。

### B. Node：`listProjects` 只调一次

1. `host/projects.js` 新增 `list(signal)`，执行 `bin/bid list --json`。
2. `index.js` 的 `service.listProjects` 改为调用一次 `engine.list`，保留现有逻辑：用 `factsForPage` 生成字段、截止时间兜底（改为使用返回的 `creation_deadline`）、合并 `scheduler.run(name)` 的运行状态、出错项目显示为 `runState: 'error'`，并把 `holes` 原样带上。**除新增的 `holes` 外，返回结构不变。**
3. 删除 `files.creationDeadline`（只有这一处调用）和逐个项目调用的循环。`engine.listProjects`（只扫描目录）`runs` 还在用，保留。
4. 整条命令失败（超时、引擎报错）时，`listProjects` 返回可读的错误，不再逐项伪造错误行。

### C. 前端：首页关口 ④ 改为读列表里的 `holes`

1. `client-main.js` 的 `waitingLine` 改为从列表项读取 `holes`。
2. 删除 `otherIds` 状态、对应的 `usePolling`（首页每 5 秒逐个请求 `status`）、`WaitingProjects` 的 `others` 参数及其 `useEffect`。如果 `saveStatus` 和 `status` Map 删完后只剩项目页在用，就按实际用法精简，不留没人调用的代码。
3. 知识库页的前端不动。
4. 改完重建 `plugin/bidflow/client.js`。

## 验证（只测改动点）

1. **Python**：只测 `bid list`，覆盖：
   - 正常项目；
   - 损坏的 `state.json`：只有这一项报错，其余照常；
   - 子项目的截止时间读取；
   - 关口 ④ 项目带 `holes`，且与 `details` 返回的一致。

   在测试副本上计时：63 个项目的 `bin/bid list --json` 应在 0.3 秒以内，记下实测值。
2. **Node**：`plugin/bidflow/test/host.test.mjs` 里涉及 `listProjects` 和 `statistics` 的用例直接改原文件，按用例名筛选，只跑这些：
   - `上传创建、重名和大小校验，列表发现新增与删除`；
   - `引擎超时返回可读错误，项目列表仍显示该项目`：改为单个项目出错时列表仍显示该项目，整条命令超时时返回可读错误；
   - `先读 Word 段章数，再提交主体和关口，统计使用项目元信息与知识库夹具`；
   - 第 1580 行附近验证截止时间兜底的用例。
3. **前端**：`client.test.mjs` 只跑首页"待你处理"相关的用例（grep `holesShort` 或 `waitingForYou` 定位），断言改为从列表项读取 `holes`。
4. **专用 DSH Web 实例**：
   - 先核实 3080 端口运行的是 `./tests/dsh-web.command` 启动的进程，即 `DSH_HOME=tests/.dsh-web`；
   - 改完代码后停掉它，用同一命令、默认端口重启，不另开端口；
   - 只读打开首页和知识库页，在 NOTES 里记录两页首次加载时 `statistics`、`listProjects` 的耗时，并确认首页不再逐个请求 `status`；
   - 每个页面截一张图，存到 `tests/fixtures/f15/web/`。
5. 不跑 `suites.sh`，不跑全流程，不调用模型。

## 硬性约束

- 已有项目只读；网页验证只用 `tests/.dsh-web/workspace/` 的副本，只读查看。
- 不改 `eval/`、真实 `library/`、真实 `wiki/`。
- 测试和证据只放本地 `tests/`；已有测试直接改原文件，不建副本，不提交 Git，不用 `git add -f`。
- 不新增依赖，不写兼容层、迁移或 fallback。
- 不读取或使用 `/Users/ooo/Documents/售前/合同/`。
- 只用本地 qwen（127.0.0.1:8000），本片不应调用模型。
- 不改实例的模型通道或密钥配置；不点击、不批准权限弹窗。

## NOTES

结果写入 `plugin/briefs/F15-project-list-batch-NOTES.md`，内容包括：

- 改动文件清单；
- 删除的代码清单：逐个调用的循环、`creationDeadline`、`otherIds` 轮询，以及其他随之没人调用的代码；
- 改前改后的耗时对比：`bid list`，首页和知识库页的首次加载；
- 测试结果。

做完停下，等待审核。
