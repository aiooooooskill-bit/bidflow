# F15 项目列表批量读取验收记录

2026-12-19，在专用 DSH Web 的 63 个项目副本上完成 A、B、C。批量命令 5 次均低于 300 毫秒。首页首轮及下一轮刷新都只请求了 `statistics`，没有逐项目请求 `status`。

## 耗时对比

| 测量项 | 改前 | 改后 |
| --- | ---: | ---: |
| 命令行读取 63 项 | 9,480 ms（简报记录的逐项 `status`） | 125.53 ms（`bid list --json` 中位数） |
| 首页首次 `statistics` | 7,009.6 ms | 268.5 ms |
| 首页从点击 bidflow 到项目表出现 | 7,029.5 ms | 288.3 ms |
| 知识库页首次 `listProjects` | 7,177.1 ms | 149.5 ms |
| 知识库页从点击导航到知识库标题出现 | 7,191.2 ms | 165.1 ms |
| 同时发出的 `wiki snapshot` | 134.0 ms | 134.7 ms |

命令行基线取自 [F15 简报](F15-project-list-batch.md)，此次未重跑旧的逐项命令。改后每次启动一个新进程，从执行 `bin/bid list --json` 到进程退出并收完标准输出，依次为 140.06、127.19、124.98、125.53、123.97 ms。5 次结果相同，每次输出 90,802 字节。详见 [命令行计时](../../tests/fixtures/f15/list.json)。

页面数据为改前、改后各一次实测。Chrome 使用相同视口，在专用实例中先进入首页，再打开方法论知识库。RPC 耗时取浏览器请求开始到接收完响应的时间。页面耗时取点击到首个能检测到目标元素可见的动画帧，不含启动 DSH 的时间。

**样本限制**　两版首页和知识库均返回 63 项，其中 40 项在改前就已报错。副本中这 40 份旧状态缺少 `steps.focus`，改后逐项报告缺失字段，未补写、迁移或剔除。其余 23 项可读，其中 1 项停在关口 ④。耗时反映这批副本的实际构成。

## 改动文件

| 文件 | 改动 |
| --- | --- |
| `bid/cli.py` | 增加不带项目名的 `bid list --json` 入口和帮助。 |
| `bid/engine.py` | 复用 `growth.project_names()` 按名称遍历。列表与只读状态共用 `_read_only_status`，不获取项目状态写锁。读取创建时截止时间，单项失败只返回名称和原因，遍历中消失的项目跳过。关口 ④ 和 `project_details` 共用 `_chapter_details`，待补章节按数量降序排列。 |
| `bid/lots.py` | `parent` 接受本次状态中已读到的元信息，避免重复读取子项目的 `meta.json`，沿用父项目按包号反查子项目名的校验。关系不匹配或创建记录不可读时，创建截止时间为 `null`。 |
| `plugin/bidflow/host/projects.js` | `list(signal)` 执行一次批量命令，沿用引擎超时和错误处理。保留 `listProjects(signal)` 供 `runs` 扫描目录。 |
| `plugin/bidflow/index.js` | `service.listProjects` 映射批量结果，保留页面字段、运行状态和错误行。只有缺少截止时间且 `facts` 未完成时才用 `creation_deadline`。前端只新增关口 ④ 的 `holes`。 |
| `plugin/bidflow/host/files.js` | 删除创建截止时间读取函数，文件来源查询继续使用 `inputRoot`。 |
| `plugin/preview/src/client-main.js` | 首页直接显示列表里的待补总数和首章数量。项目页只保留单个项目状态并校验项目名，归档标签按当前项目或首页列表取值。 |
| `plugin/bidflow/client.js` | 已通过 `npm --prefix plugin/preview run build` 重建，产物 13,873,526 字节。 |

保留 `state.json` 和 `meta.json` 存储。知识库页前端、项目页 `status` RPC 和 `bid/flow.py` 均未修改。未增加依赖、SQLite、兼容路径或迁移。

## 删除的代码

- 列表先扫描目录再逐个 `await engine.status` 的循环，以及逐项捕获子进程失败的逻辑。整条命令失败直接返回可读的 `bidflow/engine-failed`。
- `files.creationDeadline` 及列表侧对它的调用。
- 首页的 `otherIds`、`setOtherIds`、`fills`、同步项目名的 `useEffect`、每 5 秒通过 `Promise.allSettled` 逐个读取 `status` 的轮询。
- `Overview`、`WaitingProjects` 传递的 `status` 和 `others`，以及 `waitingLine` 的 `details` 参数。
- 多项目 `status` Map、`saveStatus` 批量合并函数及前端测试里的旧 Map 参数。

## 定向验证

| 本地原文件 | 筛选范围和结果 |
| --- | --- |
| [tests/test_engine.py](../../tests/test_engine.py) | [4/4 通过](../../tests/fixtures/f15/py.log)。仅运行 `EngineTest.test_list_*`，验证项目筛选和排序、只读状态等值、损坏状态隔离、子项目截止时间和反向校验、关口 ④ 的非空待补明细与 `project_details` 一致且按数量降序。 |
| [host.test.mjs](../bidflow/test/host.test.mjs) | [4/4 通过](../../tests/fixtures/f15/host.log)。按完整用例名选择上传与新增删除、单项错误与整条超时、Word 创建与统计、多文件分包与父子截止时间。原超时用例分别验证损坏项目保留错误行、正常行可用、整条命令超时返回可读错误。统计用例还核对了 `facts` 完成后停止兜底、空 `holes` 原样传递。 |
| [client.test.mjs](../bidflow/test/client.test.mjs) | [1/1 通过](../../tests/fixtures/f15/client.log)。只运行含“待你处理”的首页统计用例。列表提供两章 3 处和 1 处，页面显示全文 4 处、人员 3 处。 |

原进程 PID 80301 的启动参数、父进程、工作目录和 `DSH_HOME` 均与 `./tests/dsh-web.command` 一致。停掉原进程并确认端口已释放后，从仓库根目录用同一命令无参数重启。新进程 PID 40636 仍监听 `127.0.0.1:3080`，使用 `tests/.dsh-web/workspace/` 副本。

浏览器只读检查见 [本地脚本](../../tests/fixtures/f15/web.mjs)、[改前记录](../../tests/fixtures/f15/before.json) 和 [改后记录](../../tests/fixtures/f15/after.json)。改前首页另发 1 次 `status`。改后首页显示后再观察 5.7 秒，第二轮 `statistics` 用时 181.9 ms，两轮合计 0 次 `status`。页面显示“全文 23 处待补，‘项目团队’9 处”，批量结果共 4 章 23 处。[首页截图](../../tests/fixtures/f15/web/home.png) · [知识库页截图](../../tests/fixtures/f15/web/wiki.png)

项目文件清单按路径、字节数、修改时间和 inode 排序计算摘要，[改前](../../tests/fixtures/f15/projects-before.sha256)与[改后](../../tests/fixtures/f15/projects-after.sha256)一致。测试及证据仅保留在本地。未运行全套测试或全流程，未调用模型，未改模型通道、密钥或真实数据，未提交 Git。
