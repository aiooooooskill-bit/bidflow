# T1 固定测试夹具

2026-12-14 在原工作区实施。测试数据和公共辅助都放在 Git 已忽略的 `tests/` 下。未暂存或提交 Git。未改产品源码。

## 夹具清单

[夹具 README](../../tests/fixtures/README.md) 包含来源、状态和可执行的重建步骤。已按该步骤另建一份候选快照，逐文件比对一致。夹具含 README 共 611 个文件，43,771,500 字节，约 41.74 MiB。`du -sh tests/fixtures` 显示占用 43M。

| 夹具 | 文件数 | 来源和用途 |
| --- | ---: | --- |
| `projects/上海银行` | 304 | `/private/tmp/claude-501/s/721174058541/scratchpad/backup-上海银行-12132345`。占位核对 8/9，训练样本 135 条，台账 497 条。历史输出只保留用到的响应文件和 `run6/review.json`。 |
| `projects/P2浦发` | 136 | 当前同名项目的一次性快照。冻结在②确认目录，保留 14 条人工记录及 246 条台账。 |
| `projects/嘉兴` | 4 | 当前同名验证集项目的状态、解析单元、章节和角色。 |
| `projects/验证浦发` | 1 | 当前同名项目的 Word 原件。分包输入由用例生成，无需复制真实多包项目。 |
| `library/` | 125 | 当前企业库的档案、样例说明、50 个模块、61 张被引用的图片、9 份资质和 3 份财务 PDF。 |
| `wiki/` | 32 | 当前知识库 31 页和含 28 条记录的变更日志。 |
| `eval/` | 8 | 当前上海银行及嘉兴的标注集、5 份指定结果和 `label_eval.py`。具体文件名见 README。 |

## 测试调整

- `tests/fixture_workspace.py` 统一管理 Python 用例的临时目录、模块路径、子进程环境和知识页缓存。`test_delivery.py`、`test_written.py`、`test_library.py`、`test_interpret.py`、`test_outline.py`、`test_organization.py`、`test_engine.py`、`test_files_lots.py`、`test_wiki_growth.py` 均使用此辅助。评测脚本在临时副本中加载。
- `test_shell.py` 和 `test_review_unhandled.py` 仍现场生成项目，也使用隔离的资料库和知识库，避免导出等下游调用读取默认目录。
- `tests/fixture-workspace.mjs` 为 `plugin/bidflow/test/host.test.mjs` 和 `client.test.mjs` 提供相同的临时目录结构。复制时保留文件时间，Host 假评测脚本和待审文件只写临时目录。删除 `tests/project_fixture.py` 及其所有调用，运行时无需改写 P2 的初始关口。
- 上海银行备份的正文和写作题中分别有 107 和 82 处绝对图片路径。夹具用 `@library/` 表示资料库，Python 和 Node 复制时将它替换成当前临时资料库的位置。

## 断言变更

仅调整 Client 归档页用例。原模拟标签固定写成“③ 确认投标人”，现在按关口号取标签并检查“② 确认目录”。原先只检查归档位置的值类型，现在精确检查 `archived_at_step` 为 `{ gate: 2 }`。Python 与 Host 原有断言均保留，135 条训练样本、14 条人工记录等期望值未改。

## 防回归

`tests/test_fixture_isolation.py` 随 unittest 自动运行。它扫描 `tests/` 和 `plugin/bidflow/test/` 的 Python、JS、MJS 用例及辅助代码，排除夹具内容。检查仓库根路径拼接、直接相对路径、模板字符串以及按目录变量复制，命中时报告文件和行号。另检查项目内的绝对图片引用和缺失附件。

用相同规则回查修改前源码，11 个文件中命中 36 处，修改后为 0。额外用临时 Python 审计钩子检查 Python 套件及 Host、Client 启动的 Python 进程，未记录对四个真实目录的文件打开或目录枚举。持久化的防回归检查是静态检查，未引入运行时依赖。

## 工作区验收

| 执行目录 | 命令 | 结果 |
| --- | --- | --- |
| 仓库根目录 | `.venv/bin/python -m unittest discover -s tests` | 97/97 通过，含新增的 2 项检查 |
| `plugin/bidflow` | `node --test test/host.test.mjs` | 29/29 通过 |
| `plugin/bidflow` | `node --test test/client.test.mjs` | 16/16 通过 |
| 仓库根目录 | `node --test tests/review-unhandled.test.mjs` | 3/3 通过 |
| `plugin/preview` | `npm run build` | 通过，生成的 `client.js` 与构建前逐字节相同 |

## 数据完整性

每次比对均递归列出目录和文件，包含隐藏项。以相对路径为键，目录记为 `dir`，文件记为内容的 SHA-256。按键排序生成 UTF-8 JSON 清单，再逐字节比较。

首轮检查期间，真实 `eval/runs/` 于 17:43:09 新增 `上海银行-p37-aa1104a7004a4cfa9b17fe6af248053d-1.json`。该结果包含 954 条预测，耗时 239 秒。同批次第二项嘉兴评测由已运行的 DeepSeek Harness 进程启动。原有 4,591 个文件路径及内容均未变动，保留了并行评测产物。

在 17:44:24 至 17:46:04 重新执行上表全部五项验收，未排除任何真实文件。四个真实目录的 4,592 个文件和 414 个目录前后完全一致。夹具的 611 个文件和 93 个目录也完全一致。

| 清单 | 验收前后相同的 SHA-256 |
| --- | --- |
| 真实项目、资料库、知识库和评测目录 | `554be23e061b949365429d73acdd26aff4ecfa925db9c6a147c96da92b82b871` |
| `tests/fixtures/` | `616130bb1bb6baabe26cf1415b8c1aa3018c9eaf7f3401e0c91988274f6ffa1e` |
