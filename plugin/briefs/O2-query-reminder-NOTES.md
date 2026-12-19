# O2 免交组的查询缺件提醒

## 2026-12-18 DSH Web 复验

**通过。** 从仓库根目录运行 `./tests/dsh-web.command --no-open --port 0`，在 Chrome 的 DSH Web 中打开 bidflow，使用 `tests/.dsh-web/workspace/projects/W2·O2提醒`。在⑥直接切换到⑦终稿页查看提醒，未确认关口、生成 Word 或调用模型。首轮每页都有 7 组查询缺件，其中 2 组来自已有的裁判文书网缺口，5 组为本次恢复的冲突提醒。

每次只改临时副本中的指定数据，然后在 Web 中分别打开⑥和⑦。下表的“查询”只统计查询截图。“卡片总数”还包含一个 V2C03G01 证书缺口，因此原数据的页面显示“共 8 处”。上方另列的 9 条“资料已移除”来自测试资料库缺少 W2 实件，不计入该卡片。

| W2 场景 | ④免交、⑥待提供且未补件 | 查询 | 卡片总数 | ⑥审查截图 | ⑦终稿截图 |
| --- | --- | ---: | ---: | --- | --- |
| 原始数据 | G06–G10，各一次 | 7 | 8 | [⑥ 原数据](../../tests/.dsh-web/workspace/O1-O2-Web/O2-06-original.png) | [⑦ 原数据](../../tests/.dsh-web/workspace/O1-O2-Web/O2-07-original.png) |
| 为 R491 补入分组及已补件记录 | G07–G10，仅 G06 消失 | 6 | 7 | [⑥ 已补件](../../tests/.dsh-web/workspace/O1-O2-Web/O2-06-provided.png) | [⑦ 已补件](../../tests/.dsh-web/workspace/O1-O2-Web/O2-07-provided.png) |
| R492 改判“满足” | G06、G08–G10，仅 G07 消失 | 6 | 7 | [⑥ 满足](../../tests/.dsh-web/workspace/O1-O2-Web/O2-06-satisfied.png) | [⑦ 满足](../../tests/.dsh-web/workspace/O1-O2-Web/O2-07-satisfied.png) |
| 临时移走 `out/review.json` | 7 个免交组均未提醒 | 2 | 3 | [⑥ 无审查文件](../../tests/.dsh-web/workspace/O1-O2-Web/O2-06-no-review.png) | [⑦ 无审查文件](../../tests/.dsh-web/workspace/O1-O2-Web/O2-07-no-review.png) |

组号均属 V1C06。逐项核对浏览器显示的[⑥卡片文本](../../tests/.dsh-web/workspace/O1-O2-Web/O2-06-original.json)和[⑦卡片文本](../../tests/.dsh-web/workspace/O1-O2-Web/O2-07-original.json)，四种场景下两页均一致。新增五组都显示“⑥ 判待投标人提供”和④的完整免交理由。格式汇总 V1C06 和 V2C04G01 均未误报。补件场景只在副本构造已有补件状态，未实际上传材料。复验后恢复了审查文件，核对 `review.json`、`review-groups.json`、`review-actions.json`、`picks.json` 均与开始时逐字节相同。

![DSH Web ⑥审查页，缺件卡片含七组查询及一项认证证书](../../tests/.dsh-web/workspace/O1-O2-Web/O2-06-original.png)

![DSH Web ⑦终稿页，同样显示五组冲突提醒和两组原有查询缺口](../../tests/.dsh-web/workspace/O1-O2-Web/O2-07-original.png)

---

## 此前的本地验证

**W2 夹具的⑥审查页和⑦合册页均由 2 组查询缺件提醒恢复到 7 组。** 新增信用中国 3 组、国家企业信用信息公示系统 2 组。原有的两组裁判文书网查询提醒不变。问题记录见 [L3-W-fix 第 261 行](L3-W-fix-NOTES.md#L261) 和 [第 289 行](L3-W-fix-NOTES.md#L289)。

## 修改范围

产品代码只改 [bid/delivery.py 的 `_warnings` 第 93–103 行](../../bid/delivery.py#L93)。将原有的 `review.json` 读取移到共享条目判断之前。共享条目仍按原逻辑从 `provided` 扣减。对④判“本组无需原件”的证明组，只要同一条目既被⑥判为“待投标人提供”，又不在扣减后的 `provided` 中，就调用一次 `missing('pick', …)`。提醒保留④完整理由，不修改④判断或 `picks.json`。

[⑥第 230 行](../../bid/delivery.py#L230) 和 [⑦第 432–433 行](../../bid/delivery.py#L432) 共用这份提醒。未改页面、知识页、选材逻辑或合册正文。

## W2 两页的完整 pick 提醒

两页的 `(chapter, label)` 清单在改前逐项相同，改后也逐项相同。下表按组号与原始 `label` 合并重复行，数字为每页出现次数。两页各自的原始返回清单见[本地测试记录](../../tests/fixtures/o2-query-reminder/results.log)。

| 证明组 | 改前 | 改后 | label |
| --- | ---: | ---: | --- |
| V1C06G01 | 1 | 1 | 资料已移除 · 暂停使用，请重新选择 |
| V1C06G02 | 1 | 1 | 缺少2023年1月1日至今投标人在中国裁判文书网“贪污行贿”查询截图（加盖公章、无不良记录） |
| V1C06G03 | 1 | 1 | 缺少2023年1月1日至今法定代表人在中国裁判文书网“贪污行贿”查询截图（加盖公章、无不良记录） |
| V1C06G04 | 1 | 1 | 资料已移除 · 暂停使用，请重新选择 |
| V1C06G05 | 1 | 1 | 资料已移除 · 暂停使用，请重新选择 |
| V1C06G06 | 0 | 1 | ⑥ 判待投标人提供；④ 判无需原件：原文3.2项下失信被执行人名单明确“以招标代理机构查询结果为准”并由代理机构网络查询，投标人不自行交件 |
| V1C06G07 | 0 | 1 | ⑥ 判待投标人提供；④ 判无需原件：重大税收违法失信主体名单同样由招标代理机构查询评判，无需投标人提交截图 |
| V1C06G08 | 0 | 1 | ⑥ 判待投标人提供；④ 判无需原件：政府采购严重违法失信行为记录名单由招标代理机构查询评判，投标人无需交件 |
| V1C06G09 | 0 | 1 | ⑥ 判待投标人提供；④ 判无需原件：经营异常名录信息由国家企业信用信息公示系统由招标代理机构查询评判，投标人无需交件 |
| V1C06G10 | 0 | 1 | ⑥ 判待投标人提供；④ 判无需原件：严重违法失信名单（黑名单）由招标代理机构查询评判，投标人无需交件 |
| V1C10 | 5 | 5 | 资料已移除 · 暂停使用，请重新选择 |
| V2C03G01 | 1 | 1 | 缺质量管理体系认证证书与信息技术服务管理体系认证证书（有效期内） |
| V2C03G01 | 1 | 1 | 资料已移除 · 暂停使用，请重新选择 |
| **全部 pick 提醒** | **12** | **17** | **其中查询缺件 2 → 7** |

精简夹具使用现有测试资料库，未复制 W2 的实件。因此两次都含 9 条“资料已移除”提示，另有 1 条 V2C03G01 的证书缺口。这 10 条均未变化。V1C06 的 R144、R408 为“满足”，V2C04G01 的 R086 为“不满足”，这两个免交组前后均无提醒。

## 夹具与用例

从只读的 `projects/冒烟·L3-W2/` 复制 7 个文件到 [冒烟·L3-W2-提醒](../../tests/fixtures/projects/冒烟·L3-W2-提醒/)，共 239,785 字节。复制时逐文件比对一致。未改 O1 的目录夹具。

| 文件 | 用途 |
| --- | --- |
| `meta.json` | 项目投标主体 |
| `out/outline.json`、`out/ledger.json` | 还原原件章、证明组和对应条目 |
| `out/picks.json` | ④免交理由、原有缺口和选用记录 |
| `out/review.json` | ⑥逐条结论 |
| `out/review-groups.json`、`out/review-actions.json` | ⑥分组及补件状态 |

在原 [tests/test_delivery.py 第 33–83 行](../../tests/test_delivery.py#L33) 新增 4 个用例。每个用例都在独立副本中直接读取 `_review_page` 和 `_assemble_page` 的 `warnings`，检查免交组的提醒次数、双方判断、④理由、既有两组查询文案及 `picks.json` 内容不变。

| 场景 | 两页实际结果 |
| --- | --- |
| W2 原数据 | V1C06G06–G10 各 1 条，共 5 条新增提醒 |
| R491 已补件 | 仅 G06 消失，其余 4 组仍在 |
| 删除副本的 `review.json` | 7 个免交组均无提醒 |
| R492 改为“满足” | 仅 G07 消失，其余 4 组仍在 |

原始⑥分组只有 R086 和 R080。[`review.groups`](../../bid/review.py#L144) 按组号关联处理记录，单独写入 R491 的动作不会进入 `provided`。因此补件用例在临时副本增加 R491 分组并写入 `provided=True`，只验证已补件后的提醒行为，未上传资料或改变真实项目。

## 跳过审查后会不会读到旧结论

**如果旧的 `out/review.json` 仍在当前输出目录，会。** [`_warnings` 第 93–103 行](../../bid/delivery.py#L93) 直接读该文件，不检查本轮审查状态。符合条件且未补件的条目仍会触发提醒。[`review.current` 第 15–18 行](../../bid/review.py#L15) 对审查明细做的状态检查不约束这里。提醒不会去读取 `_history` 或 `run*/review.json`。

- **从⑤或更早步骤正常重跑，再选择不做审查。** 按[步骤依赖](../../bid/flow.py#L28)和[重跑范围](../../bid/rerun.py#L109)，初审随占位核对一起重置。`out/review.json` 属于[初审产出](../../bid/rerun.py#L22)，会被[移入历史目录](../../bid/rerun.py#L117)。它已在移走清单中，第 126 行的条件不成立，不会作为复审共享输入恢复。[第 168–173 行](../../bid/rerun.py#L168)清除审查选择。正常走这条路径，旧结论不会触发提醒。
- **在⑤确认时选择不做审查。** [第 734–735 行](../../bid/engine.py#L734)记录选择，[第 483–486 行](../../bid/engine.py#L483)和[第 506 行](../../bid/engine.py#L506)跳过审查相关步骤。这个动作本身不删除结果文件。无文件时没有新增提醒，若当前目录有残留则存在上述风险。
- **已做初审，在⑥跳过处理。** [第 736–738 行](../../bid/engine.py#L736)设置 `review_bypass`，仅跳过回写和复审，保留已生成的本轮结论。⑦仍会显示符合条件的缺件提醒。

以上为代码核对，未改重跑或跳过逻辑。

## 测试命令与输出

仅执行下列两条测试命令。修改前，新增用例中的 3 个场景在两页都复现漏报，共 6 个子测试失败。修改后全部通过。采集清单用的临时打印已移除，最终输出如下。

```bash
.venv/bin/python -m unittest discover -s tests -p test_delivery.py -v
```

```text
test_copies_covers_labels_and_checks (test_delivery.DeliveryTest.test_copies_covers_labels_and_checks) ... ok
test_cover_and_envelope_scope (test_delivery.DeliveryTest.test_cover_and_envelope_scope) ... ok
test_current_only_validation_retry_and_finalize (test_delivery.DeliveryTest.test_current_only_validation_retry_and_finalize) ... ok
test_empty_and_cross_chapter_groups (test_delivery.DeliveryTest.test_empty_and_cross_chapter_groups) ... ok
test_export_layout_and_final_gate (test_delivery.DeliveryTest.test_export_layout_and_final_gate) ... ok
test_group_failure_retry_and_bypass (test_delivery.DeliveryTest.test_group_failure_retry_and_bypass) ... ok
test_marks_from_facts_and_old_plan (test_delivery.DeliveryTest.test_marks_from_facts_and_old_plan) ... ok
test_marks_require_source_instructions (test_delivery.DeliveryTest.test_marks_require_source_instructions) ... ok
test_review_materials_scope_rewrite_comments_and_table (test_delivery.DeliveryTest.test_review_materials_scope_rewrite_comments_and_table) ... ok
test_runner_from_pending_holes_to_confirmation (test_delivery.DeliveryTest.test_runner_from_pending_holes_to_confirmation) ... ok
test_exempt_queries_without_review (test_delivery.QueryReminderTest.test_exempt_queries_without_review) ... ok
test_provided_entry_clears_only_its_query (test_delivery.QueryReminderTest.test_provided_entry_clears_only_its_query) ... ok
test_satisfied_entry_clears_only_its_query (test_delivery.QueryReminderTest.test_satisfied_entry_clears_only_its_query) ... ok
test_w2_exempt_queries_still_requested (test_delivery.QueryReminderTest.test_w2_exempt_queries_still_requested) ... ok

----------------------------------------------------------------------
Ran 14 tests in 23.650s

OK
```

```bash
.venv/bin/python -m unittest discover -s tests/fixtures/l3-1-fix3 -p test_fix3.py -k test_no_originals_and_actual_gap -v
```

```text
test_no_originals_and_actual_gap (test_fix3.Fix3.test_no_originals_and_actual_gap) ... ok

----------------------------------------------------------------------
Ran 1 test in 0.148s

OK
```

未调用模型，未跑完整流程、全套脚本或桌面冒烟。测试、夹具和原始日志仅保存在本地 `tests/`，未暂存或提交。
