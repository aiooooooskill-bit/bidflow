# O2：④ 判免交、⑥ 判待提供时仍要提醒

工作目录 `/Users/ooo/Documents/AIwork/bidflow`。

## 问题

L3-W-fix 桌面复验（`plugin/briefs/L3-W-fix-NOTES.md` 第 261、289 行）发现以下现象：

- ④ 资料选用把五个专项查询组判为“本组无需原件”，理由是“以招标代理机构查询结果为准”。
- ⑥ 审查对这些组对应的条目仍判“待投标人提供”。
- ⑥ 和 ⑦ 的专门缺件提醒从 7 组降到 2 组，漏了信用中国三项、国家企业信用信息公示系统两项。

用 `projects/冒烟·L3-W2` 的现有数据（只读）核对，判免交的组共 7 个：

| 证明组 | 条目 | ⑥ 结论 | 本片后应否提醒 |
| --- | --- | --- | --- |
| V1C06（格式汇总） | R144、R408 | 满足 | 否 |
| V1C06G06 | R491 | 待投标人提供 | **是** |
| V1C06G07 | R492 | 待投标人提供 | **是** |
| V1C06G08 | R493 | 待投标人提供 | **是** |
| V1C06G09 | R494 | 待投标人提供 | **是** |
| V1C06G10 | R495 | 待投标人提供 | **是** |
| V2C04G01 | R086 | 不满足 | 否（不满足走审查归组，不归缺件提醒） |

根因：`bid/delivery.py::_warnings` 第 98 行遇到 `no_originals` 直接 `continue`，不再看 ⑥ 的结论。

## 规则

证明组被 ④ 判为“本组无需原件”时，只要该组有任一条目同时满足下面两点，仍按缺件提醒：

- ⑥ 的结论（`out/review.json` 的 `result`）是“待投标人提供”；
- 不在 ⑥ 已补件的条目集合 `provided` 里。`provided` 就是函数里现有的那个集合，含共享条目的扣减逻辑。

其他情况保持不变：

- 没做审查（没有结论），或结论是满足、不满足、待人工核对、线下办理的，判免交的组照旧不提醒。
- 没判免交的组，提醒逻辑不动。
- 不改 ④ 的判断，不回写 `picks.json`。提醒只用于提示冲突，由用户决定是否补交。

## 改动

1. `bid/delivery.py::_warnings`：把第 98 行的直接跳过，改成按上面的规则判断。命中时调用现有的 `missing('pick', uid, '④ ' + unit['title'], unit['section_title'], label, None)`。`label` 要同时说明两边的判断，例如：
   `⑥ 判待投标人提供；④ 判无需原件：<④ 理由>`
   理由过长时可以截断，但要保留开头。读取 `review.json` 沿用第 93–95 行的现有方式，不新开读取路径。
2. ⑥ 审查页（`_review_page`）和 ⑦ 合册页（`_assemble_page`）都从 `_warnings` 取提醒，改这一处两页都生效，不另改页面。
3. 不改 wiki、`pick.py`、前端、合册正文。不新增配置、兼容或 fallback。

## 验证（只测这次改动）

用户要求：**只针对修改的点做测试**。不跑全流程，不跑 `suites.sh`，不做桌面冒烟，不调用模型。

1. **夹具**：从 `projects/冒烟·L3-W2` 复制出页面和 `_warnings` 所需的最小文件，放到 `tests/fixtures/projects/冒烟·L3-W2-提醒/`。具体复制哪些文件，按代码实际读取的来定，在 NOTES 列出。原项目只读。O1 的 `冒烟·L3-W2-目录` 夹具不要改动。
2. **用例**：加在原有的 `tests/test_delivery.py` 里，不建新文件。做法与 `tests/fixtures/l3-1-fix3/test_fix3.py::test_no_originals_and_actual_gap` 相同，优先断言 `_review_page` 和 `_assemble_page` 返回的 `warnings`。如果页面依赖的文件太多，就直接测 `_warnings`，并在 NOTES 说明原因。
   - **W2 原数据**：`stage == 'pick'` 的提醒里有 V1C06G06–G10 共 5 组，`label` 含“待投标人提供”和 ④ 的理由；V1C06、V2C04G01 没有提醒。
   - **已补件**：把 R491 放进 ⑥ 已补件（在副本里改 `review-actions.json`，或用 `review.save_action` 正常保存）。V1C06G06 的提醒应消失，其余 4 组仍在。
   - **未做审查**：在副本里删掉 `review.json`。7 个判免交的组都不提醒，与改前一致。
   - **结论不是待提供**：把 R492 的结论改成“满足”。V1C06G07 不提醒。
3. **只运行**：
   ```bash
   .venv/bin/python -m unittest discover -s tests -p test_delivery.py -v
   ```
   `test_fix3.py::test_no_originals_and_actual_gap` 原本就覆盖判免交，再从原入口单独跑这一个用例：
   ```bash
   .venv/bin/python -m unittest discover -s tests/fixtures/l3-1-fix3 -p test_fix3.py -k test_no_originals_and_actual_gap -v
   ```

## 需要在 NOTES 回答

- 跳过审查之后，如果之前那一轮留下的 `review.json` 还在，旧结论会不会触发新提醒？查重跑和跳过审查时这个文件怎么处理，给出结论和代码位置。只说明，不改。

## 硬性约束

- 已有项目只读；不改 `eval/`、`library/`、真实 `wiki/`。
- 测试和夹具只放本地 `tests/`；已有测试直接改原文件，不建副本，不提交 Git，不用 `git add -f`。
- 不新增依赖，不写兼容层、迁移或 fallback。
- 不读取或使用 `/Users/ooo/Documents/售前/合同/`。
- 不调用模型；不点击、不批准权限弹窗。

## NOTES

写到 `plugin/briefs/O2-query-reminder-NOTES.md`，包括：

- 改动的函数和行号；
- W2 夹具上改前和改后 `pick` 阶段的提醒清单（证明组和 `label`）；
- 夹具复制了哪些文件；
- 测试命令和输出；
- 上面“旧 review.json”问题的结论。
