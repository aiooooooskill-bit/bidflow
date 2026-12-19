# D-remove：删除二次发现

工作目录 `/Users/ooo/Documents/AIwork/bidflow`。用户已决定**删除二次发现**，依据见 [D-measure-NOTES](D-measure-NOTES.md)：两份金标文件 177 个废标或资格单元中，台账完全未引用的为 0；9 个项目 17 组结果里真漏项只有 1 处引用缺口；待复核条目约 90% 是噪音；类型标错（约 2.8%）二次发现抓得也不稳定。

项目尚未上线，**不保留兼容**：不写迁移、不留开关、不保留旧数据的读取路径。已有项目里的 `out/discover.json`、对齐报告等旧产物不需要处理，新代码不再读取它们即可。

本片分两段：

- **第一段**：删除、回归。做完停下。
- **第二段**：桌面复验，等 Claude 审核通知后再开始。

## 要删除的

先全面查出所有依赖，列成清单写进 NOTES，再删除。已知涉及：

- `bid/steps.py` 的 `discover_tasks`、`discover_check`、`discover_retry` 及步骤注册；`bid/engine.py`、`bid/flow.py`、`bid/rerun.py`、`bid/cli.py` 中的二次发现步骤、命令和重跑范围。
- `bid/views.py` 的 `discovery_gaps`、`DISCOVER_VIEW`（10-二次发现对齐报告）；`bid/interpret.py` 中的二次发现复核、类型分歧（D2）、补进台账等决策逻辑。
- `bid/wiki.py`、`bid/wiki_review.py`、`bid/growth.py` 中与 discover 步骤相关的部分。
- 前端：`plugin/preview/src/client-main.js` 的“二次发现对齐”复核页、计数、类型分歧界面；`plugin/preview/src/knowledge-locale.js` 的相关文案；`plugin/bidflow/index.js` 中的对应 RPC。重建 `client.js`。
- `.dsh/skills/bid-discover/`。
- 相关测试用例（L3-W-fix 的 D2 用例、`plugin/bidflow/test/client.test.mjs` 的二次发现用例等）：直接修改或删除原文件，不建副本。

## 要保留的

- **D3 撤销手工新增的台账条目**：② 及其他手工建立的条目仍需要撤销。入口从“二次发现对齐”移到合适的位置（例如 ① 台账或 ② 的手工条目处），说明放在哪里、理由是什么。撤销的权限和回退范围逻辑不变。
- 逐段标注、台账整理（包括其自身的“上一轮没有整理到的单元”补问）、废标和资格解读视图，以及 ⑥ 的废标审查，都不受影响。逐一确认它们不依赖 discover 的输出。
- `eval/label_eval.py` 已按类型输出废标、资格的召回率和精确率。**用它来监测类型标错的风险**：本片只需确认该指标可用，并在 NOTES 中记下当前基线（上海银行、嘉兴各跑 2 次，只看两次都稳定的数值）。不改 eval 代码和金标。

## wiki

- `解读/废标与资格识别` 只用于 discover 步骤。删除前核对：其中“资格指投标人准入门槛、对产品或服务内容的要求不属于资格”等口径，逐段标注所用的知识页里是否已有。没有的话，把**通用口径**移入标注页，并写发布稿；确认后再删除这一页。
- `wiki/README.md`、`文件/本包适用范围.md` 中提到二次发现的地方一并修改。
- wiki 只改 `tests/fixtures/wiki/`，发布稿放 `tests/fixtures/d-remove/wiki-drafts/`，附 `改动理由.md`，由 Claude 发布。如果改动了标注页的口径，用 `eval/label_eval.py` 对比改动前后的废标、资格召回率，变差就不合入。

## 文档

- `plugin/docs/OSS-RESEARCH.md` 中“二次发现 = 多轮召回，保留”一条，改为记录这次的删除及依据（指向 D-measure-NOTES）。

## 验证

- `grep -rn "discover\|二次发现" bid/ plugin/preview/src plugin/bidflow/index.js wiki/ .dsh/`（排除 `__pycache__`）结果写进 NOTES，剩下的每一处说明原因。
- 回归：`bash tests/fixtures/l3-1-fix3/suites.sh <名称>` 全部通过，各专项从原入口直接运行通过。
- 用冒烟副本跑一遍 ①：步骤列表里没有二次发现，① 页面正常，台账、解读视图正常，记录 ① 的耗时，与冒烟·L3-W2 对比。

## 硬性约束

- 不得读取或使用 `/Users/ooo/Documents/售前/合同/`。
- 已有项目只读，需要运行时复制到 `tests/fixtures/d-remove/`。
- 不改 `eval/`、`library/`、真实 `wiki/`。
- 测试和证据只放本地 `tests/`，已有本地测试直接改原文件，不建副本，不提交 Git，不用 `git add -f`。
- 不新增依赖，不写兼容层、迁移或 fallback。
- 只用本地 qwen（127.0.0.1:8000）。
- 不点击、不批准权限弹窗。

## 第二段：桌面复验（Claude 通知后再开始）

重启 DSH，新建 `冒烟·D`，设置与 `冒烟·L3-W2` 相同，跑到 ⑦ 合册。核对：流程中没有二次发现；① 页面和计数正常；手工条目的撤销入口可用；记录整包耗时并与 冒烟·L3-W2 对比；L3-W-fix 已通过的各项（X1～X3）没有回退。截图存到 `tests/fixtures/d-remove/desktop/`。

## NOTES

写在 `plugin/briefs/D-remove-NOTES.md`：依赖清单、删除的文件和行号、保留项的位置、wiki 改动、eval 基线、grep 结果、回归结果、耗时对比。
