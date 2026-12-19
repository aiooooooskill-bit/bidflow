# F1：关口 7 改 6、新建项目选主体代表日期、不委托

工作目录 `/Users/ooo/Documents/AIwork/bidflow`。前端改版第一片，后端先行，界面只做到链路能跑通。逐页重做从 F2 开始。

依据：

- `plugin/docs/UI-V2-GAP.md` 第一节和第四节；
- 交互原型 `plugin/design/v3-interactive/index.html`：新建项目对话框和关口条；
- 用户 2026-12-18 的决定（见下）。

**开工前提**：L3-2a 和 F0（`plugin/briefs/F0-create-recognition.md`）都已审核通过。新建项目对话框沿用 F0 加的识别结果和日期字段。L3-2a 会改 `binding.py`、`originals.py`、`build.py`、`credentials.py`、`placement.py` 和 `test_library.py`、`test_s1fix2.py`，与本片重叠，两片不能同时动手。

项目尚未上线，**不保留兼容**：已有项目的 `state.json` 和 `meta.json` 不迁移，旧项目编号错位不处理。不写兼容层或 fallback。

## 用户已定

1. **关口变成 6 个**：① 解读 views、② 目录 assign、③ 资料 pick、④ 补填 holes、⑤ 审查 group（可选，默认跳过）、⑥ 终稿 assemble。必须停的关口是 ④ 和 ⑥。原来的 ③ 投标人关口删除。
2. **新建项目时选投标主体、授权代表、投标日期。** 授权代表的下拉框里多一项：“不委托（法定代表人亲自签署）”。
3. **不委托时**：授权委托书部分留空，并加 Word 批注“本项目由法定代表人亲自签署，不委托代理人”。原件位置不放授权代表身份证，只放法定代表人身份证。
4. **分包**：新建项目时程序已经能识别出多包（`bid/lots.py::command`）。选好要投的包后，会建子项目并复制父项目的 `meta.json`。新建时选的主体、代表、日期作为各包的默认值，各包可在自己的项目设置里改代表。

## 要做的

### A. 关口重编号（后端）

- `bid/flow.py::GATES` 改成 `{1: 'views', 2: 'assign', 3: 'pick', 4: 'holes', 5: 'group', 6: 'assemble'}`。
- `bid/project.py`：`REQUIRED_GATES = {4, 6}`；新项目的 `gates` 改成 `list(range(1, 7))`。
- 逐一改掉按编号判断的分支。已知有：
  - `engine.pass_gate` 中 2、3、5、6、7 的特殊处理：原 3 的 `confirm_representative`、`require_reselect` 要挪走，见下文 B；
  - `engine._gate_states` 的审查跳过；
  - `delivery.py` 的 `gates.get('7')`；
  - `organization.py` 的 `'7' not in state['gates']`；
  - `review.save_action` 的“请在关口 ⑥ 处理”。
  
  先用 `grep -rn "gates\|_gate\|关口\|[①②③④⑤⑥⑦]" bid/ plugin/` 列出全部出处，写进 NOTES，然后逐处修改。
- 提示文字里的圈号同步改，包括 O2 新加的“⑥ 判待投标人提供；④ 判无需原件”，改后应是“⑤ 判……；③ 判……”。

### B. 删除 ③ 投标人关口和 `prep` 步骤

- **先删减**：删除 `prep` 程序步骤（`flow.STEPS` 中的 `build.run_prep`），以及它在 `DEPENDENCIES`、`rerun.py`、`organization.py` 中的依赖（如 `ready = state['steps']['prep']['status'] == 'done'`）。投标人信息在建项时就已具备，不再需要这一步。删除前把依赖清单写进 NOTES。如果某处确实离不开，保留，并在 NOTES 说明原因。
- `bidder.md` 的日期，改由新建项目时写入。
- 原来在 ③ 确认时做的事：
  - `confirm_representative`：建项时选了代表就直接确认，不需要再停一次；
  - `require_reselect`：中途修改主体或代表后，要求重新选材。改到“修改投标人或代表”这个动作上触发，保持原来的行为。
  
  修改入口沿用 `organization.command` 的现有命令，只是不再要求处在关口 ③。

### C. 新建项目选主体、代表、日期

- 新建项目的命令新增三个字段：投标主体（必选）、授权代表（必选，可选“不委托”）、投标日期（可空）。
  - 主体写入 `meta['bidder']`。
  - 代表写入 `meta['representative']`，状态为已确认。
  - 日期写入 `bidder.md` 的“日期”行。
- 投标日期的默认值来自 F0 的建项识别（递交截止日），用户可以改；F0 识别失败时日期留空，由用户手填。**不要**在 ① 解读之后再回填日期，以免出现两个来源。之后用户可以在项目设置里改。
- 分包：父项目建子项目时，`meta.json` 已经复制了主体和代表。`bidder.md` 也要复制到每个子项目，或者让子项目改读父项目的日期，选一种最简单的做法，说明理由。各包的项目设置里可以单独改代表。
- **不改** L3-2a 新增的有效期核对日函数。它取的是递交截止日，和投标日期是两个概念。

### D. 不委托

- 在 `meta['representative']` 里明确记下“不委托”，不要用空值表示。
- 写作和填表：
  - 授权代表相关的占位（`【授权代表】`、`【授权代表身份证号】` 等）不填值，保留占位，并按现有的“留空并批注”机制在授权委托书的位置加上面那句批注。
  - 法定代表人相关的值照常填写。
  - 先查清现有的批注机制（`review.blank_unhandled` 和合册批注），复用它，不另建一套。
- 原件位置和选材：授权代表身份证不进候选，也不提醒缺件；法定代表人身份证照常处理。
- 授权委托书这一章仍按招标文件的格式保留，不删章。

### E. wiki 删除步骤号

下面 5 页里的关口编号会拼进提示词。一律删除步骤号，改成不带编号的说法，例如“以 ③ 确认的投标人为准”改为“以本项目设置的投标人为准”，“⑥ 按使用位置提示补齐”改为“终稿时按使用位置提示补齐”：

- `写作/已给出的值与占位`
- `写作/占位判断`
- `文件/分包识别`
- `审查/审查结论`
- `组织/资料选用`

同时核对全部 wiki 有没有遗漏的圈号。wiki 只改 `tests/fixtures/wiki/`，发布稿放 `tests/fixtures/f1/wiki-drafts/`，附 `改动理由.md`，由 Claude 发布。只删编号、改说法，不改口径。

### F. 前端（只做到能跑通，不做视觉重做）

- 新建项目对话框加上主体、代表（含“不委托”）、日期三项。分包确认流程不变。
- 关口条和各页文案改成 6 个关口；删除 ③ 投标人关口页。项目设置里能看到并修改主体、代表、日期。
- 前端代码在 `plugin/preview/src/`，改完重新生成 `plugin/bidflow/client.js`。

## 验证（只测改动点）

1. **单元测试**：受关口编号影响的测试文件，直接改原文件。已知有：

   > test_delivery、test_engine、test_interpret、test_l2fix2、test_l2fix3、test_l2fix4、test_library、test_organization、test_outline、test_review_unhandled、test_review_fix4_auto3、test_s1fix2、test_s1fix3、test_s1fix3b、test_shell、test_written

   只运行这些文件，以及 `plugin/bidflow/test/` 中受影响的前端测试。新增用例：
   - 建项写入主体、代表、日期；
   - 子项目继承设置，并可单独改代表；
   - 中途改代表时触发重新选材；
   - 不委托：授权代表占位留空并带批注，原件位置没有授权代表身份证；
   - 必须停的关口是 ④ 和 ⑥。
   
   不跑 `suites.sh` 全套，不跑全流程。
2. **专用 DSH Web 实例**（按 AGENTS.md 第 9 条）：已运行就复用，否则从仓库根目录执行 `./tests/dsh-web.command`，使用默认端口。只用 `tests/.dsh-web/workspace/` 下的副本。在浏览器里核对：
   - 新建项目对话框有三项，“不委托”可选；
   - 新建一个多包项目，只做到分包确认，各包设置继承正确、能单独改代表；
   - 用已有副本项目确认关口条是 6 个，没有投标人关口，审查标为可选；
   - 顺带补验 L3-2a 未做的网页核对：在一个副本项目里看 ③ 资料、④ 补填、⑥ 终稿的证件过期提示，文案为“递交截止日（YYYY-MM-DD）前已过期”，或在截止日无法确定时显示“按今天判断”；
   - 截图存到 `tests/fixtures/f1/web/`。
   
   不调用模型，不跑解读到合册。

## 硬性约束

- 已有项目只读；测试和网页复验只用副本。
- 不改 `eval/`、`library/`、真实 `wiki/`。
- 测试和证据只放本地 `tests/`；已有测试直接改原文件，不建副本，不提交 Git，不用 `git add -f`。
- 不新增依赖，不写兼容层、迁移或 fallback。
- 不读取或使用 `/Users/ooo/Documents/售前/合同/`。
- 专用 Web 实例不重复启动、不换端口；不点击、不批准权限弹窗。

## NOTES

写到 `plugin/briefs/F1-gates-new-project-NOTES.md`，包括：

- 编号出处清单和逐处改法；
- `prep` 删除的依赖清单；
- 不委托的批注实现路径；
- wiki 改动对照；
- 测试命令和输出；
- 网页截图。

做完停下，等待审核。
