# S1-fix1 识别失败诊断

2026-12-15 · [任务书](S1-fix1-recognition-failure.md) · [桌面续跑记录](S1-NOTES.md#续跑s1-fix1-后)

## 第一段改动

| 文件 | 改动 |
| --- | --- |
| [bid/recognition.py](../../bid/recognition.py#L300) | 对照当前知识页的类型、适用固定项和证明页，逐项报告缺少及多出的字段和顶层键。缺项按定义顺序，多项按答卷顺序。两层同时有问题时一次报告，字段不是对象时直接说明格式。仍拒绝不合格答卷。 |
| [plugin/bidflow/host/recognition.js](../bidflow/host/recognition.js) | 抽取重问重新取题，附上上一轮具体校验原因。只在识别队列内去掉资料库引擎的命令前缀。每阶段独立保存返回的原答，成功进入下一阶段即释放上一阶段原答，最终失败才交给 `recognizeStop`。取消、卸载不传原答。 |
| [bid/intake.py](../../bid/intake.py#L385) | 失败时将该阶段回答存入识别记录的 `failed_answers`。重试从原文件清单重建识别记录，新版本从第一页开始。保留原件文件名、上传名、文件顺序和页数。未补写历史错误，未保留失败时的中间转写页。 |

每条原答包含 `stage`（第 N 页转写或字段抽取）、`attempt`（从 1 开始）、`finish`、`reasoningChars` 和 `answer`。保存未经裁剪的回答正文，推理只记字符数。没有模型回答的失败不凭空生成原答。旧 C12 记录原样留到用户界面发起重试，见本地 `initial-C4978d2e40ae0.json`。页面沿用现有错误提示，未增加原答展示。其他命令的错误格式未改。

## 验证与旧断言

证据保存在 [tests/fixtures/s1/fix1/](../../tests/fixtures/s1/fix1/)。专项先在旧实现运行，能复现字段差异不具体、抽取重问没有原因、失败记录缺原答。见 `red-python.log` 和 `red-host.log`。临时工作区的集成测试使用构造答卷，走真实 Host 队列、引擎校验、原答写入、页面快照、重试和取消。真机阶段使用本地模型。

- `tests/l2-host.test.mjs` 原断言要求重问里不能出现“旧规则”或“检索问句”。改为仍须重读最新题目且不混入旧题，同时断言“多出字段：检索问句”及完整校验原因进入重问。新增最终失败只留当前阶段、两条长原答、空答与截断、取消时不留首答的验证。
- `tests/test_l2fix1.py` 的旧 C01 样本同时多出三个顶层键和一个内层字段。首轮全套 142 项中这一项失败，初版在顶层报错后即返回。现合并两层差异，断言逐项匹配关键属性、内容说明、检索问句和业务类型，保留拒收及缺失项用 null 的要求。见 `first-python.log` 和 `targeted.log`。
- 新增 `tests/test_s1fix1.py` 和 `tests/s1fix1-host.test.mjs`。覆盖仅缺、仅多、同时缺多、顶层错误、非对象、共享索引、合同页首、旧版本回写拒绝、重试、取消，以及 Host 到页面快照的错误文字。全部测试文件仅在本地，未添加依赖、暂存或提交。

### 最终全套

| 执行目录 | 命令 | 结果 | 本地证据 |
| --- | --- | --- | --- |
| 仓库根目录 | `.venv/bin/python -m unittest discover -s tests` | 142/142，62.468 秒 | `python.log` |
| `plugin/bidflow` | `node --test test/host.test.mjs test/client.test.mjs` | 55/55，66.47 秒 | `node.log` |
| 仓库根目录 | `node --test tests/s1fix1-host.test.mjs tests/review-unhandled.test.mjs` | 额外 4/4，3.23 秒 | `supplement.log` |
| `plugin/preview` | `npm run build` | 成功，13,848,046 字节 | `build.log`、`code.sha256` |

指定套件共 197 项，连同补测共 201 项通过。专项复跑未重复计数。客户端构建前后 SHA-256 同为 `af25216a8d01f01922eeeb585e9f4d8f8f5ff790dd412ee9fe53174e9f8bc7d0`。

### 第一段真实目录比对

专项前保存路径和 SHA-256，起点与上轮 S1 的收尾清单相同。全套和构建后用同一脚本复算，四份清单用 `cmp` 逐字节核对，4,717 个文件及 435 个目录均无增删或变化。见 [测试前](../../tests/fixtures/s1/fix1/before.log)、[测试后](../../tests/fixtures/s1/fix1/after.log)。

| 目录 | 文件数 | 目录数（含根目录） | 前后相同的清单 SHA-256 |
| --- | ---: | ---: | --- |
| projects | 4,282 | 381 | `4adc93443d79c3dc7b7a38908887ddb20136bfed4d6cb1a733cae79a756137c6` |
| library | 372 | 40 | `115746122fbeabd341263b655f655acf97ac3cfa0b6b6eb93b2aef473e8df8f1` |
| wiki | 42 | 10 | `4b784db42d34a563acb2c5b8f15efb7185e119ce4b8715aa637a64f95b66c060` |
| eval | 21 | 4 | `a144d85d902b63fbc438b39c988b76324adadee01ad40e6941c57d6a7a886047` |
