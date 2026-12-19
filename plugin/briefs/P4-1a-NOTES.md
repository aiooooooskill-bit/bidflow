# P4-1a 自动化测试隔离与文件锁

2026-12-19，macOS。复用专用 DSH Web 实例的 3080 端口，监听进程 PID 43659。未启动其他实例，未操作桌面端、识别逻辑或真实项目数据。

## 零、独立测试目录

- 插件测试从插件包整体移到 `tests/plugin/`，更新了相对导入。Node 和 Python 夹具使用 `tests/.test-env/tmp/` 下的临时工作区，用例结束后清理，原始夹具只读。探针、回放及评测输出留在 `tests/.test-env/`。
- 用插件版本计算共用环境 `tests/.test-env/runtime/venv-0.1.0`。uv 缓存和测试日志也在独立目录中。Node 测试通过本地 `tests/bin/uv` 把 Host 传来的每个工作区的环境路径统一到这份环境，再执行实际的 uv。插件在 DSH 中仍按自己的数据目录选择虚拟环境。
- Web 工作区没有 `bidflow-test-*` 残留，未删除其他文件。根目录 `.venv/` 暂留，因只读夹具内的历史脚本仍直接引用它，例如 `tests/fixtures/s1/fix3b/check-docx.sh` 和 `tests/fixtures/l3-1-fix4/direct.sh`。本次执行的测试均未使用它。
- 测试和两套环境均由 Git 忽略。工作区内已有的 P4-1 复核记录保持原样。

## 一、跨进程文件锁

`engine/bid/locks.py` 统一提供 `locked(path, read_only)`。读操作使用共享锁，文件不存在时直接读取。写操作用排他锁，退出时在 finally 中解锁。项目和资料库保留原有锁文件，wiki 使用 `wiki/.lock`。资料库仍支持嵌套调用，wiki 在进入和退出临界区时清除页面缓存。

知识库轮询在出厂内容未变化时只申请读锁。需要更新出厂记录和待审条目时才申请写锁，取锁后再次核对，避免重复提交。

已更新 pyproject.toml 和 uv.lock。使用 `uv run --project plugin/bidflow/engine --frozen` 安装并验证 portalocker 4.5.0。4.x 在 Windows 上使用共享锁需启用 win32 扩展，见 [portalocker 官方包说明](https://pypi.org/project/portalocker/)。锁文件中 pywin32 312 仅在 Windows 上安装。

## 二、验证结果

| 验证范围 | 结果 |
| --- | --- |
| 移动测试后、替换锁前 | 插件 60/60，Python 34/34 |
| 替换锁后最终复跑 | 插件 60/60，Python 38/38 |
| Python 用例构成 | test_engine 20，test_wiki_growth 11，资料库 CLI 1，夹具隔离 2，文件锁 4 |
| 锁并发 | 在项目、资料库和 wiki 上分别验证无锁读取不创建文件、两进程可同时读、写锁阻塞读者且释放后读到原子替换的新内容。另测出厂版本未变化时读取知识页不会新建锁。 |
| 旧实现检查 | 在整个引擎目录用 grep 搜索 `fcntl` 和 `O_DIRECTORY`，0 处匹配，退出码 1。 |
| 测试结束 | 仅有一份测试虚拟环境，临时工作区残留 0 个。 |

最终一轮自动化测试前后递归比较目录项，仓库统计单独排除了测试环境及下表另列的 Web 工作区。

| 路径 | 测试前 | 测试后 | 新增 |
| --- | ---: | ---: | ---: |
| 系统 TMPDIR | 25948 | 25948 | 0 |
| /tmp | 25888 | 25888 | 0 |
| ~/bidflow | 不存在 | 不存在 | 0 |
| 仓库 | 105891 | 105891 | 0 |
| tests/.dsh-web/workspace/ | 4550 | 4550 | 0 |

首轮隔离测试期间系统临时目录出现过两个来源未确认的空目录，未手动删除，后续已消失。最终完整复跑没有此现象。列表统计和测试日志保存在 `tests/.test-env/logs/checked-changes.json`、`checked-node.log`、`checked-python.log`。

浏览器验收单独进行。总览显示进行中 59、已完成 1。已暂停的项目、企业资料库和知识库均能打开。首次浏览时 Web 实例在自己的 runtime 中安装了新依赖，并创建了 wiki/.lock。优化轮询后复查，知识页 33、待审 6、变更日志 29，刷新前后相同，页面无报错，Web 工作区无新增目录项。

### 本地复跑

从仓库根目录在独立子 shell 执行，避免影响正常的开发环境。

```sh
(
  source tests/test-env.sh
  node --test tests/plugin/*.test.mjs
  uv run --project plugin/bidflow/engine --frozen -q python -m unittest -v \
    test_engine test_wiki_growth \
    test_library.LibraryTests.test_cli_snapshot_independent_of_completed_pick_and_review \
    test_fixture_isolation test_locks
)
grep -rnE 'fcntl|O_DIRECTORY' plugin/bidflow/engine
```

只在 macOS 上验证。未进行 Windows 实测，未改 OCR，未制作安装器或迁移真实数据。

## Claude 复核（2026-12-19）

- 按“本地复跑”重跑：插件 60/60，Python 38/38；引擎源码中 `fcntl`、`O_DIRECTORY` 0 处。
- 测试前后统计系统临时目录、`~/bidflow` 和仓库（排除 `tests/.test-env/`）的目录项：136393 → 136393，没有新增。
- `bid/locks.py` 读用共享锁、写用排他锁，锁文件不存在时直接读；portalocker 在 macOS 上底层同样是 flock，行为与原实现一致。
- `tests/bin/uv` 靠去掉 PATH 第一项找真实 uv，只在测试里使用，可以接受。
