# P4-1a 测试目录独立与 Windows 代码兼容（2026-12-19）

## 目标

推 GitHub 预发布版之前：自动化测试改用独立的 `tests/.test-env/`；引擎去掉只有 macOS/Linux 才有的文件锁写法，代码层面不再阻断 Windows。**Windows 不在测试范围内**（AGENTS.md 第 10 条），不做 Windows 实测、不出 Windows 识别方案。macOS 行为不变。

## 现状

- `bid/engine.py`、`bid/library.py`、`bid/wiki_review.py` 顶部 `import fcntl`，Windows 上引擎**一导入就失败**。
- 三处锁都要共享锁（读）和排他锁（写）：项目 `.state.lock`、资料库 `_写入.lock`、wiki 目录本身（`os.O_DIRECTORY`，Windows 没有）。

## 零、测试环境独立目录（AGENTS.md 第 10、11 条，先做）

- 新建 `tests/.test-env/`，作为自动化测试唯一的可写目录，与 `tests/.dsh-web/` 并列。
- `tests/fixture-workspace.mjs`、`tests/fixture_workspace.py`：临时工作区改建在 `tests/.test-env/tmp/`（现分别在 `tests/.dsh-web/workspace/bidflow-test-*` 和系统临时目录）；`UV_PROJECT_ENVIRONMENT` 统一为 `tests/.test-env/runtime/venv-<插件版本>`，所有测试共用，不再每个工作区建一份。
- `plugin/bidflow/test/` 整体移到 `tests/plugin/`，改相对路径；`host.test.mjs` 中 `tmpdir()` 改为 `tests/.test-env/tmp/`。
- 清理 `tests/.dsh-web/workspace/` 里残留的 `bidflow-test-*` 目录（只删这个前缀）。
- 仓库根目录的 `.venv/` 如已无引用则删除。
- 验证：跑一遍插件测试和引擎测试前后对比，系统临时目录、`~/bidflow`、仓库根目录、`tests/.dsh-web/workspace/` 都没有新增文件。

## 一、文件锁改用 portalocker

- 选 `portalocker`：跨平台，支持共享锁和排他锁，持续维护。`filelock` 只有排他锁，会把并发读变成串行，不选。
- 写一个 `bid/locks.py`：`locked(path, read_only)`，三处统一调用，删掉 `fcntl`。
- wiki 不再锁目录，改锁 `wiki/.lock` 文件。读时如果锁文件不存在，照资料库现有做法直接读，不新建文件。
- `pyproject.toml` 加依赖，重新生成 `uv.lock`，用 `--frozen` 确认能装。

## 不做

- 不改识别（Windows 识别方案暂不做）；不做 Windows 安装器或 Windows 实测；不迁移真实数据（用户 2026-12-19 决定先不迁）。

## 验证（只测改动点）

- 引擎单元测试 test_engine、test_wiki_growth，加资料库 CLI 相关用例，经 `uv run --project plugin/bidflow/engine --frozen` 运行。
- 新增锁测试：两个进程同时读不互相阻塞；写时读等待；写锁释放后读到新内容。
- 引擎源码中不再出现 `fcntl`、`O_DIRECTORY`（grep 确认）。
- 插件测试 `node --test tests/plugin/*.test.mjs` 全部通过。
- 完成后写 `plugin/briefs/P4-1a-NOTES.md`。
