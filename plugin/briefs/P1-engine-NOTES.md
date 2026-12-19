# P1 引擎交付说明

## 文件变更

- `bid/engine.py` 实现并行步骤状态、按章归并标注、租题与交卷、文件锁、旧状态迁移和旧版 `next` 适配。
- `bid/flow.py` 声明步骤依赖，沿用 `STEPS` 的步骤名称和下游顺序。
- `bid/steps.py` 生成全文前缀与短提示词。项目概况的补问只核对缺漏字段，之前通过核对的字段继续保留。
- `bid/cli.py` 添加 JSON 命令和 `run`，更新 `bin/bid -h` 的帮助。
- `bid/runner.py` 调度本地模型请求，按前缀哈希预热，按并发空位补题并输出耗时。
- `tests/test_engine.py` 使用临时项目副本、假模型和多进程交卷验证关键行为。
- `plugin/briefs/P1-engine-NOTES.md` 是简报指定新增的交付说明。

## 状态与推进

`state.json` 的 `version` 为格式版本，固定为 `2`。`revision` 在提交状态变更时递增，对应 `status --json` 返回的 `version`。单次命令可提交多次状态变更，例如先完成程序步骤，再租出子任务。只读查询和重复交卷均沿用当前修订号，首次读取旧格式会持久化迁移结果。

`steps` 按步骤名存放 `status`、`tasks` 和 `results`。步骤有 `waiting`、`active`、`done` 三种状态。子任务按 ID 保存，状态为 `pending`、`leased`、`done` 或 `gave_up`，另有 `items`、`attempt`、适用时的 `chapter`，以及租出和完成时间。`results` 以子任务 ID 对应现有核对函数的解析结果。达到补问上限的任务保留已解析的部分答案。

`map` 完成后开放 `label` 和 `discover`，租题在就绪步骤之间轮转。`label` 的某章原题及补问都终结后，该章写入 `out/labels.json`，并可在下次租题时派出台账题。达到上限仍未标注的单元沿用 `未答` 占位。`facts` 等待全部标注结束，`views` 等待 `facts`、`ledger`、`discover` 都完成。`views` 后按 `STEPS` 顺序推进。

同一项目的状态、交卷和归并由 `.state.lock` 串行保护，`state.json` 原子替换。`events.jsonl` 继续保留步骤和补问记录，新增 `leased` 及 `submitted`，后者记录实际传入的 `seconds`，省略时按租出后经过的时间计算。`report` 可读取旧事件记录和新的交卷记录。

## JSON 接口

以下命令均输出一行 JSON。示例使用测试项目名和简短的提示词节选。

```sh
bin/bid prefix 测试项目 --json
bin/bid lease 测试项目 --max 1 --json
bin/bid submit 测试项目 label/c03-b01 --answer-file /tmp/回答.txt --seconds 3.25 --json
bin/bid status 测试项目 --json
```

- `prefix` 在章节角色完成前返回 `{"hash":null}`。角色完成后返回 `hash` 和 `text`，哈希为全文前缀 UTF-8 内容的 SHA-256。
- `lease` 返回本次新租出的 `tasks`、当前已生成任务的 `pending` 和 `leased` 总数、`waiting_steps` 以及项目 `done`。`--max` 限制本次新租数量，省略时取四道，传 `0` 可只推进步骤和回收过期租约。

```json
{"tasks":[{"key":"map/map","step":"map","id":"map","attempt":1,"prefix_hash":null,"prompt":"章节角色题正文","max_tokens":16424}],"pending":0,"leased":1,"waiting_steps":["label","facts","ledger","discover","views","outline","assign","prep","sections","pick","write","holes","review","rewrite","rereview","assemble"],"done":false}
```

- `submit` 按题保存答案原文与解析结果。一次缺漏交卷的示例如下。`discover` 最多两次尝试，其余步骤最多三次。重复提交已终结的任务键会返回原有核对结果。

```json
{"ok":false,"missing":["U0042"],"retry_key":"label/c03-b01-r2"}
```

- `status` 返回 `steps`、`done` 和 `version`。下面仅展示 `steps` 数组中的一项。

```json
{"name":"label","title":"逐段标注","status":"active","tasks":{"pending":5,"leased":2,"done":10,"gave_up":0}}
```

`bin/bid run 测试项目 --until views --conc 4` 会推进到解读产出。使用共享前缀的题目发送两条 `user` 消息，第一条为全文，第二条为题目。首次使用某个哈希前先发送一条全文消息，输出预算为 `1`，推理强度沿用服务端默认值。`next` 仍按旧格式提示派题，把被派出的共享前缀题拼成一份 `tasks/<步骤>/<id>.md`，并接收 `answers/<步骤>/<id>.txt`。

## 旧状态迁移

旧 `step` 指向的步骤记为 `active`，保留原有任务和结果。更早的步骤记为 `done`，其历史正式结果继续从原产出文件读取。后续步骤记为 `waiting`。`issued` 迁为 `leased`，并沿用 `issued_at` 计算过期时间。旧标注和台账题从任务 ID 恢复章号，仍需领取的共享前缀题在领取时用当前出题函数生成短正文。已处于台账步骤的旧项目沿用原来已登记的全章出题范围。旧格式如果只保存了缺漏数量，重复交卷时可用已有答案文件复原缺漏明细。

## 已知限制

- 全文前缀需要容纳在本地模型的上下文窗口中。模型质量、真实吞吐和缓存命中由真实模型验收验证。
- 文件锁依赖 POSIX `flock`。同一题在租约超过 30 分钟后可再次领取，同一个任务键以首次被接受的提交为准。
- JSON 调用方通过 `submit` 登记答案，旧子会话通过 `next` 登记写入项目目录的文件。调度器遇到持续的接口错误后停止继续领题，尚未交卷的租题按过期规则回收。

## 测试结果

在临时目录下复制上海银行、嘉兴、浦发和验证浦发做迁移及续跑验证。另用验证浦发的招标文件副本从解析跑到 `views`，核对角色、标注、概况、台账、二次发现及十份视图文件。假模型拦截了所有模型请求。

执行 `.venv/bin/python -m unittest discover -s tests`，输出如下。

```text
..........
----------------------------------------------------------------------
Ran 10 tests in 0.977s

OK
```

## 审核与真实模型验收（Claude，2026-12-10）

审核修改（直接改，未退回）：
- `steps.discover_tasks`：共享全文后，模型会把其他章的废标条款列进本章，导致核对失败并补问。题目中加入“本次只看的范围：第 N 章，单元 Uxxxx～Uyyyy”。
- `engine.report`：表格分隔行列数修正；中位耗时取整。

验收：本地 Qwen（Splash，推理强度默认，温度 0，4 路并发），验证浦发全新副本，`bid run --until views`：

| 步骤 | 子任务 | 墙钟（秒） | 单题中位（秒） | 补问 |
|---|---|---|---|---|
| 章节角色 | 1 | 13 | 13 | 0 |
| 逐段标注 | 31 | 213 | 12 | 0 |
| 项目概况 | 1 | 24 | 24 | 0 |
| 台账条目 | 9 | 260 | 47 | 0 |
| 二次发现 | 6 | 59 | 20 | 0 |
| **合计** | 48 | **275** | | 0 |

- 对比顺序执行约 300 秒（284 秒 + 章节角色），总时长快约 9%；本地 GPU 已跑满，流水线的主要收益是结果更早出现：标注和二次发现第 15 秒出第一批结果，台账第 41 秒开始出结果（全书标注要到约 230 秒才完成）。
- 10 项单元测试全部通过；`projects/` 下所有 `state.json` 与改动前一致。
