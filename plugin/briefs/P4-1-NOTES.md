# P4-1 打包与验证记录

2026-12-19 · macOS · DSH Web 专用实例 · `bidflow-dsh@0.1.0`

## 第 0 步通过

| 检查 | 结果 |
| --- | --- |
| 升级前任务 | 3080 的监听进程没有引擎子进程或模型连接。测试工作区共 63 个项目目录，59 份 state.json 中已领取任务为 0，最近一次项目事件在 12:03。 |
| 进程范围 | 原进程 PID 40636 的命令行包含 `dsh web --host 127.0.0.1`，工作目录为仓库内的 `tests/.dsh-web/workspace`，npx 缓存版本为 0.3.0-rc.3。只对该 PID 发送 TERM，端口释放后再启动。未操作桌面端。 |
| 版本 | 将本地 `tests/dsh-web.command` 固定为 `@deepseek-ai/dsh@0.3.0-rc.4`，从仓库根执行 `./tests/dsh-web.command`。新进程 PID 43659 监听 127.0.0.1:3080。通过命令行追溯至 `~/.npm/_npx/248517fe40313f6a/node_modules/@deepseek-ai/dsh/package.json`，版本为 **0.3.0-rc.4**。包内 `engines.dsh` 为 `^0.3.0-rc.4`。 |
| 插件与项目 | 浏览器插件页中 bidflow 的启用开关为 `aria-checked="true"`，无版本不兼容提示。左侧栏进入总览可见原有项目，进行中 58、已完成 1、已归档 0，自动运行 0。通过后才开始移动文件。 |

## 包和数据

- `plugin/bidflow/` 包含预构建的 client.js、Host、引擎及 uv.lock、12 个技能、初始知识库、评测标注和原有的 Apple Vision 程序。包名、组合包 patch、工具和客户端注册统一使用 bidflow-dsh。重新构建客户端用 `npm run build --prefix plugin/preview`。
- `dataRoot` 留空时取 `os.homedir()` 下的 bidflow，也可指定绝对路径。项目、资料库和会话工作区均指向该目录下的数据。目录标记为 `bidflow-data.json`，内容为 `{"format":1}`。
- wiki 和 eval 分别只在整个目录不存在时复制。打开方法论知识库时，出厂正文差异经现有“待审”页处理。已处理的同一版正文不会重复提出。标注评测和台账评测代码随引擎更新。旧的评测输出与 Obsidian 工作区设置保存在本机受忽略的 `.local-history/`，不随包分发。
- Host 直接调用 `uv run --project <包>/engine --frozen -q python -m bid`。后台标注评测使用相同的运行参数和环境，入口为 `bid.label_eval`。虚拟环境按插件版本存放到 `runtime/venv-0.1.0`。启动时检查 uv 并清理其他版本的虚拟环境。缺少 uv 时返回安装说明。
- 已删除原 shell 入口和无外部引用的早期 OCR、调试、抽取和报告脚本。未迁移仓库根目录的实际项目或资料库。

## 改动点验证

| 项目 | 结果 |
| --- | --- |
| 本地插件用例 | 16/16 通过。覆盖出厂目录与数据隔离、含空格的路径、重复启动、旧环境清理、缺少 uv、会话、建项、项目列表、分包、资料库和评测。后台评测使用包内真实入口，模型答复取自测试标注集。 |
| 引擎单元测试 | 34/34 通过。覆盖 test_engine、test_wiki_growth，以及分包和资料库 CLI 相关用例。模拟了 Windows 保留名、完整路径长度边界和 Word 占用时回滚。 |
| 实际打包 | npm pack 生成 129 个文件，含预构建客户端、两份标注、uv.lock 和有执行权限的 bin/vision。解包后在专用工作区的空目录启动，读到 33 张知识页、0 条待审、0 个项目，版本化环境位于指定数据目录。安装包未包含测试、运行数据或开发虚拟环境。 |
| DSH 页面 | 复用同一 rc.4 实例，测试 profile 链接改为 bidflow-dsh，dataRoot 指向 `tests/.dsh-web/workspace` 的绝对路径。插件详情显示两个组件均运行中，中文功能图可见。总览仍有原先的 59 个项目。 |
| 新建与恢复 | 通过页面上传工作区内的“建项识别测试.docx”。自动识别提示未成功，按程序扫描结果选包 1，创建“P4-1·打包验证·rc4 · 包1”。首次启动解读发现旧测试 wiki 缺少“解读/重点提示”。在测试副本的待审页只采纳该新增页，保留其余 6 条差异待审。继续后进入逐段标注，随后主动暂停，确认题目已释放。刷新总览可见新项目，进行中 59、已完成 1。 |

本地测试入口、夹具、日志和 Web profile 均不纳入 Git。验证使用链接安装和本地解包，未发布索引、打标签或执行安装升级与卸载回滚验收。

## 后续验证边界

- 本轮 Windows 仅处理项目名、路径长度和文件占用提示。未在 Windows 实机运行。引擎仍有 `fcntl` 与 `os.O_DIRECTORY` 依赖，Windows 运行前需处理文件锁。OCR 保持原样，Windows OCR 留给 P4-1a。
- 在实际数据目录中，若旧知识库缺少必要的生效页，需先在知识库待审页核对并采纳对应新增页。现有用户内容不会被自动替换。

## Claude 复核（2026-12-19）

- Web 实例：3080 上运行的是 PID 43659，npx 缓存里的版本是 0.3.0-rc.4。测试 profile 已链接 bidflow-dsh。桌面 profile 未安装 bidflow。
- 插件测试全量 60/60 通过。修复前“只有外部租题时等待两秒再检查”失败：测试夹具改用出厂 wiki 后，开局就同时有章节角色和重点提示两道可领的题，原测试只外部领走一道。现已改为外部领走全部可领的题，不是产品回归。
- 引擎单元测试走 `uv run --project plugin/bidflow/engine --frozen`：test_engine 20/20、test_wiki_growth 11/11 通过。
- 桌面端的 Host 进程继承了登录 shell 的 PATH（含 `~/.local/bin`），能找到 uv。
- `npm pack`：129 个文件，4.9 MB，不含测试、运行数据和虚拟环境。
- 未复核页面：实例重启后浏览器需要登录令牌，未输入。
- 仍待处理：Windows 文件锁（`fcntl`、`O_DIRECTORY`，模块导入就会失败）；真实项目和资料库仍在仓库根目录，尚未迁到 `~/bidflow`。

## 发布记录（2026-12-19，Claude）

- 私有仓库 `aiooooooskill-bit/bidflow` 已建，main 与 tag `v0.1.0-rc.1`（提交 `51c33ea`）已推送；`market/index.json` 已生成并通过官方 `parseMarketIndex` 校验，安装 spec 为 `git+https://github.com/aiooooooskill-bit/bidflow.git#51c33ea…&path:/plugin/bidflow`。
- 本机 git 经 `gh auth git-credential` 取凭据，`git ls-remote` 私有仓库可通，按 spec 安装可行。
- **索引托管**：官方要求索引源是免登录、无重定向、返回 2xx 的 `http(s)` URL；私有仓库 raw 地址 404。用户决定仓库改公开（公开前已查：提交者邮箱为 git 配置邮箱，文件中仅有招标原文里的采购联系邮箱和测试用公司名）。索引源 `https://raw.githubusercontent.com/aiooooooskill-bit/bidflow/main/market/index.json` 匿名访问 200，匿名 `git ls-remote` 可取 tag。
