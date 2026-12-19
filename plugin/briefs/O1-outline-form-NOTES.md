# O1 目录填写表的交付形态

## 2026-12-18 DSH Web 复验

**通过。** 在浏览器里复验了新目录生成和②按意见调整。两条路径均拦下 V1C10 的“原件”答卷，重问指出 U0887–U0984 内的首个多列行 U0889。修正稿写入后 V1C10 为“模板”，V1C06 仍为“原件”。

从仓库根目录运行 `./tests/dsh-web.command --no-open --port 0`，用 Chrome 打开 DSH Web 中的 bidflow。只在 `tests/.dsh-web/workspace/` 内使用已有 W2 测试夹具的副本。DSH Web 宿主和插件实际完成出题、交卷、校验、重问和保存。临时本地端点按题目[回放固定答卷](../../tests/.dsh-web/workspace/O1-O2-Web/inputs.json)，没有调用模型。此处验证程序能拒收错答并采用修正稿，不评估模型自行改对的概率。

| Web 入口及截图 | 实际结果 | Web 产生的证据 |
| --- | --- | --- |
| [W2·O1生成，首答待补 1 处](../../tests/.dsh-web/workspace/O1-O2-Web/O1-generation-running.png) | 回放 W2 [第 14 行原答](../../tests/.dsh-web/workspace/projects/W2·O1生成/answers/outline/outline.txt#L14)。[重答](../../tests/.dsh-web/workspace/projects/W2·O1生成/answers/outline/outline-r2.txt#L14)只改交付形态。两稿均为 18 章，采用修正稿。 | [重问题面](../../tests/.dsh-web/workspace/O1-O2-Web/generate-4.md#L670) · [事件 1 → 0](../../tests/.dsh-web/workspace/projects/W2·O1生成/events.jsonl) · [最终写法](../../tests/.dsh-web/workspace/projects/W2·O1生成/out/outline.json#L213) |
| [W2·O1混合，首答待补 2 处](../../tests/.dsh-web/workspace/O1-O2-Web/O1-mixed.png) | 在原答中另去掉 R055。重问把漏掉的 R055 和 U0889 的形态问题分成两段，要求完整目录。两处修正后通过。 | [分段原文](../../tests/.dsh-web/workspace/O1-O2-Web/generate-6.md#L670) · [事件 2 → 0](../../tests/.dsh-web/workspace/projects/W2·O1混合/events.jsonl) |
| W2·O1目录，[调整前](../../tests/.dsh-web/workspace/O1-O2-Web/O1-before.png) · [提交意见](../../tests/.dsh-web/workspace/O1-O2-Web/O1-opinion.png) · [重问期间](../../tests/.dsh-web/workspace/O1-O2-Web/O1-retry.png) · [调整后](../../tests/.dsh-web/workspace/O1-O2-Web/O1-after.png) | 使用已有归章的 19 章目录，按第六栏附上原章号。两次答卷仅 V1C10 写法不同。重问期间旧目录仍可见，通过后刷新，右侧显示按招标格式逐项填写，保留 30 条台账条目。 | [重问原文](../../tests/.dsh-web/workspace/O1-O2-Web/adjust-2.md#L1337) · [交卷事件](../../tests/.dsh-web/workspace/projects/W2·O1目录/events.jsonl) · [调整后的目录](../../tests/.dsh-web/workspace/projects/W2·O1目录/out/outline.json#L370) |

**截图阅读说明。** 新目录入口没有单独停在目录骨架的按钮。生成副本预置一条已领取的归章占位任务以阻止调度器派发下游工作，所以截图可能显示“条目归章”进行中。两个副本的事件记录都只有目录骨架领题和交卷。骨架完成即暂停，已清除占位，未跑归章、写作或合册。②调整首次启动时本地回放端点缺少协议要求的占位凭据，任务释放且未交卷。补齐临时设置后从“继续调整”完成两次交卷。

②的变更提示还列出 V2C04“货物来源地说明及合法取得证明”。对比[调整前存档](../../tests/.dsh-web/workspace/projects/W2·O1目录/out/_history/目录调整-a19d0cb7a810/outline.json#L592)，该章只补了原先缺省的 `template_end: null`，交付形态和条目未变。未改此行为。

![DSH Web ②调整后，V1C10 为模板，V1C06 仍为原件](../../tests/.dsh-web/workspace/O1-O2-Web/O1-after.png)

---

## 此前的本地验证

**W2 的 V1C10 已在项目副本上通过一次重问改为“模板”并写入目录。** V1C06 保持“原件”。原项目只读，未回写已有目录。

## 改动与原因

| 位置 | 改动 |
| --- | --- |
| [build.py 第 94–107 行](../../bid/build.py#L94) `outline_form_errors` | 对有模板位置且形态为“原件”或“正文”的章调用 `section_units`。遇到首个 `kind == 'row'` 且正文含 ` \| ` 的单元，每章报一次。单格行不触发，判定不依赖空格占位符 `·`。 |
| [build.py 第 110–153 行](../../bid/build.py#L110) `outline_check` | 在漏答编号后追加形态问题。[按意见调整目录](../../bid/outline.py#L352) 共用同一检查，原有调整重问逻辑保留。 |
| [build.py 第 156–166 行](../../bid/build.py#L156) `outline_retry` | 分开列出 R 编号和逐章问题，省略空段，末尾统一要求完整目录。 |
| [engine.py 第 226–234 行](../../bid/engine.py#L226) `_finalize` | 新目录有通过校验的答卷时，仅将通过稿交给 `outline_finalize`。无通过稿时仍由原逻辑按章数择优。 |
| [test_outline.py 第 11–94 行](../../tests/test_outline.py#L11) `OutlineFormTests` | 在原文件增加 6 项，含实际领题、提交、重问、读取最终目录的回放。 |

引擎改动源于回放发现的第二个问题。只修改校验后，原答和修正答卷同为 18 章，[按章数取最大值](../../bid/build.py#L170) 会取到首稿。此时 12 项中只有最终保存断言失败，实际为“原件”，期望为“模板”。筛选通过稿后该断言通过。若 3 次均未通过，仍可能保存有错误的稿件，这是计划指定的放弃行为。

## 实际重问题面

W2 原答第 14 行覆盖 U0887–U0984，其中 68 行有多列，63 行有 `·`。V1C06 的 U0836、U0837 均为单格。W2 原题未漏任何编号，[重问题目全文](../../tests/fixtures/o1-outline-form/retry.md) 在原题后追加以下文字。

```text
# 上一轮的问题

- 章“供应商基本资料（基本情况表、近年完成/正在实施/新承接类似项目一览表及情况表并随附合同关键页、近年财务状况表、近年信誉情况、控股及管理关系情况申报表）”的模板位置 U0887-U0984 含待填表格（如 U0889），交付形态必须写“模板”（报价表写“报价”）；随表要附的证明，归章时用“随表”。

请输出完整的目录，包含全部册、章和其他条目。
```

混合输入 `['R138', 形态问题, 'R139']` 的实际追加内容如下。这里的两个编号由测试传入。

```text
# 上一轮漏掉的条目

以下格式条目既没有放进任何册或章，也没有列在“其他”里，这次必须全部处理：R138,R139

# 上一轮的问题

- 章“供应商基本资料（基本情况表、近年完成/正在实施/新承接类似项目一览表及情况表并随附合同关键页、近年财务状况表、近年信誉情况、控股及管理关系情况申报表）”的模板位置 U0887-U0984 含待填表格（如 U0889），交付形态必须写“模板”（报价表写“报价”）；随表要附的证明，归章时用“随表”。

请输出完整的目录，包含全部册、章和其他条目。
```

## 验证

[本地 W2 夹具](../../tests/fixtures/projects/冒烟·L3-W2-目录/) 共 8 个文件、913,745 字节，与原项目逐文件相同。单测副本写入空的分类映射供出题，模型实测则临时使用 W2 实际格式标注，首轮题面与原始任务文件完全一致。

```bash
.venv/bin/python -m unittest discover -s tests -p test_outline.py -v
```

```text
test_adjustment_rejects_same_w2_chapter (test_outline.OutlineFormTests.test_adjustment_rejects_same_w2_chapter) ... ok
test_corrected_w2_retry_is_saved_as_template (test_outline.OutlineFormTests.test_corrected_w2_retry_is_saved_as_template) ... ok
test_existing_outlines_have_no_form_errors (test_outline.OutlineFormTests.test_existing_outlines_have_no_form_errors) ... ok
test_reject_w2_multi_column_original (test_outline.OutlineFormTests.test_reject_w2_multi_column_original) ... ok
test_retry_separates_missing_entries_and_form_errors (test_outline.OutlineFormTests.test_retry_separates_missing_entries_and_form_errors) ... ok
test_single_cell_qualification_proof_can_be_original (test_outline.OutlineFormTests.test_single_cell_qualification_proof_can_be_original) ... ok
test_confirm_saves_outline_before_downstream_reads (test_outline.OutlineTests.test_confirm_saves_outline_before_downstream_reads) ... ok
test_model_exhausts_retries_without_replacing_live_outline (test_outline.OutlineTests.test_model_exhausts_retries_without_replacing_live_outline) ... ok
test_model_retry_applies_and_undo_restores_outline_and_assignments (test_outline.OutlineTests.test_model_retry_applies_and_undo_restores_outline_and_assignments) ... ok
test_move_each_destination_and_send_remaining_to_review (test_outline.OutlineTests.test_move_each_destination_and_send_remaining_to_review) ... ok
test_rename_add_drag_delete_and_renumber_assignment_results (test_outline.OutlineTests.test_rename_add_drag_delete_and_renumber_assignment_results) ... ok
test_two_real_projects_and_legacy_destinations (test_outline.OutlineTests.test_two_real_projects_and_legacy_destinations) ... ok

----------------------------------------------------------------------
Ran 12 tests in 1.339s

OK
```

- **四组对照均无形态问题。** P2浦发、上海银行使用各自本地目录。嘉兴精简夹具缺目录，使用相同解析单元的[嘉兴 run4](../../tests/fixtures/l3-1-fix2/projects/嘉兴/out/run4/outline.json)。验证浦发仅有 Word 原件，原项目也没有目录，因此使用[浦发 run4](../../tests/fixtures/l3-1-fix2/projects/浦发/out/run4/outline.json) 作为同源对照。两项目的原件和解析单元分别逐字节相同。这一组不能视为验证浦发独立生成的目录。
- **现有目录只读核对。** 本次现场有 27 个项目目录，其中 13 个有直接路径 `out/outline.json`，共 253 章。仅冒烟·L3-W2 的 V1C10 命中。未把没有该文件的项目计作通过。
- **重问耗尽。** 临时副本首次提交 W2 原答，后两次提交不完整答卷。第 3 次进入 `gave_up`，仍按原规则取 18 章的首稿，未启动归章。

### 两个旧入口

实际执行的隔离命令、标准输出及改动前后的核对见[本地执行记录](../../tests/fixtures/o1-outline-form/replay.log)。两个原脚本均通过 `runpy.run_path(..., run_name='__main__')` 在独立进程内运行一次，所有写入指向临时副本。

1. `.venv/bin/python -B -` 执行 [local4.py](../../tests/fixtures/l3-1-fix4/local4.py)。脚本仅定义函数，因此继续调用 `fresh('烟', 临时目录名)`，输出 `local4.fresh 烟 17 章，missing=[]`。
2. `PYTHONPATH=. .venv/bin/python -B -` 执行 [pipeline.py](../../tests/fixtures/l3-1-fix2/pipeline.py)，参数为 `post`。沿用 6 份已存答卷，原入口完成后，额外的历史文件全等断言在嘉兴第 2 份失败。对 6 份答卷逐一复核，改前与改后的解析结果及 `missing` 全部一致。改前源码在内存中还原，SHA-256 与修改前记录相同。

```text
baseline bid/build.py SHA-256 6fc60226cf1e1b72e9e4f24daa469d3a84a78c1b115cdf155a8e3a0cf59b7258
嘉 1 before == after, missing=[] archive == before: True
嘉 2 before == after, missing=[] archive == before: False
--- archive

+++ before

@@ -90 +90 @@

-     "title": "“信用中国”、中国政府采购网、执行信息公开网查询截图"
+     "title": "“信用中国”、中国政府采购网、执行信息公开网查询截图及无处罚承诺书"
浦 1 before == after, missing=[] archive == before: True
浦 2 before == after, missing=[] archive == before: True
沪 1 before == after, missing=[] archive == before: True
沪 2 before == after, missing=[] archive == before: True
```

唯一差异来自历史留档。[嘉兴原答第 11 行](../../tests/fixtures/l3-1-fix2/post/嘉/outline-outline/2/answer.txt#L11) 的标题含“及无处罚承诺书”，[当时的目录第 114 行](../../tests/fixtures/l3-1-fix2/chain/post/嘉/2/outline.json#L114) 不含这段文字。该章模板位置为“无”。未改历史数据。

### 本地 Qwen 单次重问

回放原答触发 `outline/outline-r2` 后，向本机 `127.0.0.1:8000` 请求一次。模型为 `ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF:IQ3_XXS`，温度 0，推理强度 low，耗时 33.97 秒。返回 `stop`，校验结果为 `ok=True, missing=[], retry_key=None`。[模型重答](../../tests/fixtures/o1-outline-form/answer.txt#L14) 和落盘结果均为 V1C10“模板” U0887–U0984，V1C06“原件” U0832–U0841。重答同时调整了册名和部分章的归属，本次只验证交付形态。归章保持 `waiting`，未运行后续流程、全套测试或桌面冒烟。
