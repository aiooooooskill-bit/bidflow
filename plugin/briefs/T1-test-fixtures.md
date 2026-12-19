# T1：测试改用固定夹具，不再依赖真实项目当前状态

工作目录 `/Users/ooo/Documents/AIwork/bidflow`。不改 `projects/`、`library/`、`wiki/`、`eval/` 真实数据。不改产品代码（`bid/`、`plugin/bidflow/host`、`plugin/preview/src`），只改测试和测试辅助。NOTES 用简体中文。

## 问题

测试在运行时复制真实数据，并假设它停在某个状态：

- `tests/test_delivery.py`、`test_written.py`、`test_library.py`、`test_wiki_growth.py`、`test_interpret.py`、`test_outline.py`、`test_organization.py`、`test_engine.py`（`FIXTURES = project.ROOT / 'projects'`），以及 `test_files_lots.py` 复制 `ROOT/'wiki'`，都会从 `ROOT/'projects'`、`ROOT/'library'`、`ROOT/'wiki'`、`ROOT/'eval'` 复制。
- `plugin/bidflow/test/client.test.mjs` 从 `repo/projects`（P2浦发、上海银行）和真实资料库复制。
- 已有的 `tests/project_fixture.py` 是把推进过的 P2浦发 手工倒回目录关口，属于同类补丁。

2026-12-14 真实“上海银行”已经跑到终稿，工作区里直接跑测试，Python 有 11 项失败、client 有 4 项失败。在临时仓库里换回推进前的备份后，全部通过。以后真实项目每往前跑一步、资料库每换一份文件，测试都会坏。

## 怎么做

1. **建固定夹具**：新建 `tests/fixtures/`（`tests/` 已被 `.gitignore` 忽略，夹具只留本地），放一份冻结的数据快照：
   - `tests/fixtures/projects/上海银行/`：从 `/private/tmp/claude-501/s/721174058541/scratchpad/backup-上海银行-12132345` 复制。这是占位核对 8/9 的状态，现有用例都按它写。
   - `tests/fixtures/projects/` 下其他被测试用到的项目（如 P2浦发、嘉兴、多包项目等）：从当前 `projects/` 复制，按测试实际需要的状态冻结。P2浦发 在夹具里直接冻结成用例需要的状态，删掉 `project_fixture.py` 这种运行时倒回的做法；如果不同用例需要 P2浦发 的不同状态，就在夹具里分成两个目录，或者在测试里倒回，取更简单的一种。
   - `tests/fixtures/library/`、`tests/fixtures/wiki/`、`tests/fixtures/eval/`：从当前真实目录复制被用到的部分。eval 里只复制测试读到的文件。
   - 只复制测试实际用到的项目和文件，不整个复制 `projects/`。
   - 写一个 `tests/fixtures/README.md`，说明各夹具的来源、冻结时的状态（比如上海银行 = 占位核对 8/9，样本 135 条），以及以后需要刷新时怎么从真实数据重建。
2. **测试只读夹具**：上面所有测试，以及 `plugin/bidflow/test/client.test.mjs`、`host.test.mjs`（如果有），复制源都改成 `tests/fixtures/...`，用一个公共常量或辅助函数，不要每个文件各写一遍路径。测试仍然复制到临时目录后再改，不改夹具本身。
3. **期望值按夹具定**：因为夹具就是之前的状态，现有断言应该基本不用改。如果某个断言因为夹具取的是当前真实数据而对不上，改断言来匹配夹具，并在 NOTES 里列出来。
4. **防止再依赖真实数据**：加一个检查。测试运行期间，如果有用例读了 `ROOT/'projects'`、`ROOT/'library'`、`ROOT/'wiki'`、`ROOT/'eval'` 下的真实文件，就让测试失败；或者用 grep 式的静态检查。取简单可靠的一种。`bin/bid`、`bid/` 代码本身的路径不算。

## 验收

- 在工作区直接运行，不借助临时仓库，全部通过：
  - 仓库根目录 `.venv/bin/python -m unittest discover -s tests`
  - `plugin/bidflow` 下 `node --test test/host.test.mjs`、`node --test test/client.test.mjs`
  - 仓库根目录 `node --test tests/review-unhandled.test.mjs`
  - `plugin/preview` 下 `npm run build`
- 测试前后对真实 `projects/`、`library/`、`wiki/`、`eval/` 做路径和 SHA-256 比对，不能有差异。
- 搜索测试文件，确认不再出现从 `ROOT/'projects'`、`repo/projects` 等真实目录复制的写法。

## 交付

写 `plugin/briefs/T1-NOTES.md`：夹具清单和来源、改了哪些测试、改过的断言、防回归检查怎么做、测试结果、夹具大小。不提交 Git。
