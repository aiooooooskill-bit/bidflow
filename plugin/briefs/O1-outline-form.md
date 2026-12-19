# O1：目录把填写表定成原件章

工作目录 `/Users/ooo/Documents/AIwork/bidflow`。

## 问题

冒烟·L3-W2 的目录答卷（`projects/冒烟·L3-W2/answers/outline/outline.txt` 第 14 行）把“供应商基本资料”定成了 `原件`，模板位置写的是 `U0887-U0984`。这段模板里有基本情况表、业绩一览表、类似项目情况表、财务状况表、控股申报表，共 68 个多列表格行，其中 63 行有待填空格（`·`）。原件章不走模板填写，整组表格不会生成。

根因：`bid/build.py::outline_check` 只检查形态是否属于 `FORMS` 里的四个值，不检查形态和模板内容是否匹配。模型看到“并随附合同关键页”，就把整章判成了原件。

## 规则

**章的模板位置里只要有多列表格行**（`kind == 'row'`，并且 `text` 里含 ` | `），交付形态就必须是 `模板` 或 `报价`。否则视为答错，重问。

已用现有全部 28 个项目的 `out/outline.json` 扫过这条规则：只命中 W2 的 V1C10，没有误报。V1C06 也是原件章，但模板里只有单格行（U0836、U0837），不受影响。不反向检查：没有表格的模板章（如承诺书）照常是模板。

## 改动

1. `bid/build.py`：新增一个函数，参数是项目和一组章（目录答卷解析出的章），对每个违规章返回一句话：
   `章“<章名>”的模板位置 <起>-<止> 含待填表格（如 <第一个多列行编号>），交付形态必须写“模板”（报价表写“报价”）；随表要附的证明，归章时用“随表”。`
   取模板内容用现有的 `section_units(pr, start, end)`。
2. `outline_check` 末尾调用这个函数，把这些句子追加到 `missing`。这样目录生成和 ② 按意见调整（`outline.py::check_adjustment` 复用 `outline_check`）都会被校验。调整路径已经会把 `missing` 原样追加到重问题目里，不用另改。
3. `outline_retry` 目前默认 `missing` 全是条目编号。改成分两段：
   - 以 `R` 开头的编号，沿用原来的“以下格式条目既没有放进任何册或章……”；
   - 其余的句子列在“# 上一轮的问题”下面，逐条写出。
   
   两段都要求输出完整目录。
4. 不改 wiki、前端、归章、写作、合册。`响应文件目录.md` 已经写明人员表这类格式属于“模板”，这次由程序兜底。手工编辑目录：新增章没有模板位置，也没有改形态的操作，不受影响。
5. 重试用尽（`MAX_ATTEMPTS`）后沿用现有的放弃流程，不另加 fallback。

## 验证（只测这次改动，不跑全流程）

用户要求：**只针对修改的点做测试**。不跑从解读到合册，不做桌面冒烟，不跑 `suites.sh` 全套。

1. 夹具：把 W2 的最小数据复制到 `tests/fixtures/projects/冒烟·L3-W2-目录/`，包括 `meta.json`、`parse/`、`out/ledger.json`、`out/facts.json`、`answers/outline/outline.txt`。约 1 MB，不复制其他内容。原项目只读。
2. 在原有的 `tests/test_outline.py` 里加用例，不建新文件：
   - **回放 W2 原答**：`outline_check` 的 `missing` 含 V1C10 那句话，句中的编号是 U0889。
   - **把第 14 行的 `原件` 改成 `模板`** 再检查：`missing` 为空，V1C10 解析为模板。
   - **V1C06（原件，只有单格行）**：不报错。
   - **`outline_retry`**：条目编号和句子混在一起时，两段都出现在重问题目里。
   - **调整路径**：用 W2 原答走 `check_adjustment`，`missing` 含同一句话。
   - **无误报**：对 `tests/fixtures/projects/` 下已有的 P2浦发、上海银行、嘉兴、验证浦发，用它们现有的 `outline.json` 调用新函数，结果全为空。
3. 只运行（项目用 unittest；现有 6 个用例约 1 秒）：
   ```bash
   .venv/bin/python -m unittest discover -s tests -p test_outline.py -v
   ```
   另外 `tests/fixtures/l3-1-fix4/local4.py` 和 `tests/fixtures/l3-1-fix2/pipeline.py` 也直接调用了这两个函数，各从原入口单独运行一次。`tests/fixtures/*/base*` 下是旧代码快照，不用管。
4. 可选，最多一次：用本地 qwen（127.0.0.1:8000）在夹具副本上只跑目录骨架这一步，看重问后 V1C10 是否改成模板。不往下跑归章。结果写进 NOTES，不作为通过条件。

## 硬性约束

- 已有项目只读；不改 `eval/`、`library/`、真实 `wiki/`。
- 测试和夹具只放本地 `tests/`；已有测试直接改原文件，不提交 Git，不用 `git add -f`。
- 不新增依赖，不写兼容层、迁移或 fallback。
- 不读取或使用 `/Users/ooo/Documents/售前/合同/`。
- 不点击、不批准权限弹窗。

## NOTES

写到 `plugin/briefs/O1-outline-form-NOTES.md`：改了哪些函数（附行号）、重问题目的实际文本、测试命令及输出，以及可选那一步的结果。
