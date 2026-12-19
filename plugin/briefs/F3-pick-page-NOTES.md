# F3 · ③ 资料选用

2026-12-18，已完成，待审核。按本次指令给出的 F2、F2b 已审核通过这一前提执行。前两份 NOTES 保留原样。

**审核入口**　专用 DSH Web 的 `F3·资料选用·mxt1qobn` 停在③。可先看[资料关口](../../tests/fixtures/f3/web/01-资料关口.png)、[已选用和已留空](../../tests/fixtures/f3/web/10-已选用及过期提醒.png)及[原文高亮](../../tests/fixtures/f3/web/12-看原文.png)。核验结束时两项决定均已撤销。

依据为[任务书](F3-pick-page.md)、[交互原型](../design/v3-interactive/index.html)的 `g3`、`missUp`、`missUndo`、`pickTab`、`pickSrc`、`pickAi`，以及[差异文档](../docs/UI-V2-GAP.md)第二节第 3、4 条和第四节的③材料缺口。上传后由用户选用，未增加自动重跑。

## 选材决定与下游

| 位置 | 本次处理 |
| --- | --- |
| [organization.py](../../bid/organization.py) · `_edit_pick` / `command` | 去掉 AI 指定和对应撤销。模块、证明组共用“留空”，保存上一次决定。“撤销”恢复该决定或自动结果。处理缺口的“指定”也可撤销。沿用版本检查、项目事务和人工操作记录。 |
| [pick.py](../../bid/pick.py) · `decision` / `apply_selections` / `section_plan` / `write_view` | 只识别“指定”“留空”两种人工决定。留空清除当前采用、原件来源及引用，按原去重规则重算主放置节和“见某节”。分节计划以 `blank` 表示留空，资料选用视图显示“留空并批注”。没有迁移旧记录。 |
| [compose.py](../../bid/compose.py) · `plan_sections` / `gaps` | 删除手动 AI 指令和对应缺口文案。没有采用模块、没有引用其他节资料且未留空的节，沿用“无资料时的撰写”。待补信息中的 AI 撰写清单排除留空节和跨节引用。 |
| [build.py](../../bid/build.py) · `write_tasks` / `write_finalize`， [fix.py](../../bid/fix.py) · `rewrite_tasks` | 写作与不满足回写共用 `compose.writing_plan`。留空节及其独有条目不进题面和漏标核对。其他节也要响应的条目继续保留。整章留空不生成写作题，程序登记空原稿，再生成带占位的章节。 |
| [assemble.py](../../bid/assemble.py) · `_chapter_content` / `_comment_ai` | 删除只给手动 AI 节加批注的条件。按分节计划给所有缺资料正文加批注。留空证明组保留原件占位并加专门批注，避免重复添加通用原件批注。 |
| [delivery.py](../../bid/delivery.py) · `_warnings` | 原文件没有单独的 AI 模式判断。留空证明组仍产生缺件提醒，标签为“③ 已决定留空”。未改④⑤⑥的页面布局。 |
| [OrganizationPages.js](../preview/src/OrganizationPages.js) | 移除 AI 撰写按钮、原撤销分支和原 AI 计数。用共用关口栏、投标人行、证明组缺口卡片和五项筛选。保留表格、右侧逐份判断、无需原件理由、缺口、未作答、部分适用、样例、暂停、过期、其他主体及已指定等状态。 |

**正文占位**　选择在 `compose.expand` 展开稿件时按原分节顺序插入节标题和“（此处留空，待补写）”。即使写作稿多写了该标题下的内容，也会去掉。这个占位不会成为④需要填写的普通字段。原件组由合册程序输出“【此处插入原件：组标题】”。两种批注均由 `assemble._comment_ai` 写入。

- 默认撰写的批注为“本节资料库无对应资料，由 AI 按招标要求撰写，请核对”。
- 留空正文和原件的批注为“本节资料库无对应资料，已留空，请补写”。

**失效范围**　资料选用完成后，按项目空闲、未归档、未确认终稿等现有条件检查可编辑性。若分章写作已经开始并且决定确实改变，调用既有 `rerun.reset_steps(..., 'write')`，将写作及后续产出移入历史记录，保留本次选材。写作仍在等待时直接更新选用结果。没有启动写作或重跑选材。

## 缺件、上传和选用

`picks_page` 在原响应增加 `missingMaterials`、`representative`、`bidDate` 等字段。缺件列表仅含原件组，排除“无需原件”和留空。无可用选件的组列入，已选部分适用资料且有明确缺口的组也列入。已处理条目由对应行的 `resolved` 保留原缺口，重进页面仍可查看结果和撤销，不计入待处理数。

- 每项提供组号、组标题、缺口、原文引用、建议类别和可确定的资料类型。原文优先定位缺口提到的段落或台账条目，保留组内及格式依据。没有段落位置时可打开原文页。
- 按缺口、组标题、组内要求依次判断，复用 `recognition.rules` 的类型和提示词，以及 `pick.group_summaries` 对共享台账的限制。类别为资质、财务、人员、业绩，无法确定时让用户选择。类别相同但识别类型明确不符的资料不列为快捷选项。
- [PickUpload.jsx](../preview/src/PickUpload.jsx) 复用资料库对话框和主体选择控件。资质、财务复用 `DocumentDialog`，人员、业绩进入对应主体的现有新增入口。[应用外壳](../preview/src/client-main.js)负责返回③和重新查询资料清单。资料库页面不读取项目。新确认的同类资料优先展示，人工点击“选用”后沿用 `setPick` 的“指定”及原有来源校验，补件时保留已采用的有效原件。没有新增接口。
- 关口摘要的缺资料、留空、需改写只计正文，材料缺口单列。表格筛选覆盖正文和原件，先排缺资料，再排已采用部分适用资料的行，同类保持原顺序。投标人行的“修改…”进入项目设置。不委托时显示“法定代表人亲自签署”。

## 定向验证

先在仓库根目录定位受影响的 Python 文件。

```sh
grep -rln "'AI'\|pickAI\|section_plan\|gaps(" tests/*.py tests/fixtures/*/test_*.py
```

```text
tests/test_organization.py
tests/fixtures/l3-w/test_w.py
```

仅修改这两个 Python 测试文件和原前端项目页用例。W7 初跑发现旧的 `w7-ui.mjs` 在④查找选用放行按钮、在⑦查找终稿按钮。保留该脚本原文件，把实际页面数据的主体提醒、默认展开、选中行定位、提醒去重和按钮可用性检查并入原前端用例，按③和⑥核对。先跑 W7 生成本地 `w7-pages.json`，再执行客户端用例。

```sh
export WS="$PWD/tests/.dsh-web/workspace" DSH_HOME="$PWD/tests/.dsh-web" PYTHONDONTWRITEBYTECODE=1
export TMPDIR="$WS/F3/tmp" BIDFLOW_PROJECTS="$WS/projects" BIDFLOW_LIBRARY="$WS/library"
export BIDFLOW_WIKI="$WS/wiki" BIDFLOW_PENDING="$WS/pending" BIDFLOW_EVAL="$WS/eval"
export PYTHONPATH="$PWD:$PWD/tests"
mkdir -p "$TMPDIR" tests/fixtures/f3/web
npm --prefix plugin/preview run build
.venv/bin/python -m unittest -v test_organization
.venv/bin/python tests/fixtures/l3-w/test_w.py -k test_w7
node --test --test-name-pattern='插件主页面渲染两套项目夹具副本的进度、原文、解读、目录、项目设置和资料' plugin/bidflow/test/client.test.mjs
```

| 本地输出 | 最终结果 |
| --- | --- |
| [构建](../../tests/fixtures/f3/build.log) | 已生成插件客户端（13,875,158 字节），输出到 `plugin/bidflow/client.js`。 |
| [项目与 Word](../../tests/fixtures/f3/organization.log) | Ran 5 tests in 3.198s，OK。覆盖整章留空、混合章过滤、撤销恢复、真实 Word 原件与正文占位、两种批注、缺件包含和排除、类别推断、指定、⑥标签及下游失效。上海银行样例验证 5 条默认 AI 批注。 |
| [W7](../../tests/fixtures/f3/w7.log) | Ran 2 tests in 4.971s，OK。核对其他主体名称提醒、留空后消失、撤销恢复及合册。仅运行受影响的 W7 用例。 |
| [③ 前端](../../tests/fixtures/f3/client.log) | tests 1，pass 1，fail 0。核对摘要、委托和不委托、项目设置跳转、三态、选用来源参数、五项筛选和稳定排序、详情、留空与撤销及 W7。 |

## 专用 Web 证据

[进程核验](../../tests/fixtures/f3/instance.log)记录了父子进程、工作目录、专用 DSH_HOME、五个 BIDFLOW 路径和实际监听地址。每次构建后均核对身份，停止旧进程并确认端口释放，在仓库根目录执行 `./tests/dsh-web.command`。先从 25701 重启到 31012，收紧类别内的候选匹配后从 31012 重启到 31854。始终使用默认 `127.0.0.1:3080`。

[浏览器脚本](../../tests/fixtures/f3/web.mjs)以 `node tests/fixtures/f3/web.mjs` 启动，从标准输入接收本次专用实例的访问地址。Chrome 打开实际 bidflow。每次从 `F2·资料选用` 新建独立副本。来源仅有一个已选原件组，没有正文分节。脚本在新副本内布置 4 节正文、3 个原件组和对应原文引用，未替换接口响应。初次副本为 `F3·资料选用·mxt1mywb`，下表为最终副本 `F3·资料选用·mxt1qobn` 的核验结果。

| 核验 | 截图 |
| --- | --- |
| 4 节正文中 2 节缺资料、0 节留空、1 节需改写，投标人材料 2 项没找到。法定代表人亲自签署，投标日期为 2026-09-20。 | [关口页](../../tests/fixtures/f3/web/01-资料关口.png) · [修改项目设置](../../tests/fixtures/f3/web/02-项目设置.png) |
| 资质和财务分别预填同一投标主体和对应类别。遵守不调用模型的限制，只打开并取消对话框，未上传、识别或确认新文件。 | [资质](../../tests/fixtures/f3/web/03-资质上传.png) · [财务](../../tests/fixtures/f3/web/04-财务上传.png) |
| 全部 7 行，缺资料 4 行在前，需改写 1 行其次，原件共 3 行。无需原件理由、未作答和推荐候选均不适用仍可见。 | [需改写和详情](../../tests/fixtures/f3/web/05-需改写与详情.png) · [原件](../../tests/fixtures/f3/web/06-原件.png) · [缺资料](../../tests/fixtures/f3/web/07-缺资料.png) |
| 正文留空使缺资料数由 2 变 1，撤销恢复。证明组留空使没找到的材料由 2 变 1。 | [正文留空](../../tests/fixtures/f3/web/08-正文留空.png) · [证明组留空](../../tests/fixtures/f3/web/09-证明组留空.png) |
| 选用工作区已确认的 Q10“F1模拟证书”，仍显示过期提醒。未处理数归零。经设置页重进③，两条决定仍在，分别撤销后选用记录与初始值完全一致。 | [已处理](../../tests/fixtures/f3/web/10-已选用及过期提醒.png) · [撤销](../../tests/fixtures/f3/web/11-撤销复原.png) |
| “看原文”定位到预览第 38 页，企业资质证书要求已高亮。 | [原文](../../tests/fixtures/f3/web/12-看原文.png) |

[最终浏览器日志](../../tests/fixtures/f3/web.log)记录六次选用写入和前后 SHA-256。F2 来源副本与工作区资料库的文件路径及内容摘要各自一致。③ 未确认，写作、合册仍为 waiting，项目保持暂停。

未跑 suites.sh 或全流程，未调用模型，未改模型通道或密钥，未操作权限弹窗。未改真实项目、资料库、评测目录、wiki、选材题面或资料库页面。未增加依赖，测试和证据仅留本地，未暂存或提交 Git。

**停在 F3，等待审核。**

## 审核修正

本节更正上文的“失效范围”。[bid/organization.py 第 322 行](../../bid/organization.py#L322) 在 `_edit_pick` 的重置条件中加上 `unit['kind'] == '模块'`。原先所有选材变更都会触发第 323–324 行的写作重置，导致合册读不到 `chapters.json`。现在只有模块节决定改变且写作已开始时才按原规则重置写作。原件证明组的指定、添加其他主体、移除、留空和撤销均在合册时生效，保留正文及后续步骤状态。

[tests/test_organization.py 第 161–172 行](../../tests/test_organization.py#L161) 修正了原用例对失效范围的预期。先撤销原件组留空，核对步骤状态和正文字节保持不变，再撤销模块节留空，核对写作与合册回到等待状态且旧正文已归档。未修改 `tests/test_l2fix2.py`。前端未改，未重建客户端，未做网页复验。

仅执行以下三组测试，13 个用例全部通过，三个命令的退出码均为 0。

```text
$ .venv/bin/python -m unittest discover -s tests -p test_l2fix2.py -v
test_auto_cross_pause_rename_move_back_watermark (test_l2fix2.Binding.test_auto_cross_pause_rename_move_back_watermark) ... ok
test_fill_linked_rows_paused_and_removed (test_l2fix2.Binding.test_fill_linked_rows_paused_and_removed) ... ok
test_identity_manual_and_alias (test_l2fix2.Binding.test_identity_manual_and_alias) ... ok
test_missing_owner_and_assignment (test_l2fix2.Binding.test_missing_owner_and_assignment) ... ok
test_prose_person_and_added_resume_pause (test_l2fix2.Binding.test_prose_person_and_added_resume_pause) ... ok
test_reselect_as_foreign_when_already_at_review (test_l2fix2.Binding.test_reselect_as_foreign_when_already_at_review) ... ok

----------------------------------------------------------------------
Ran 6 tests in 1.365s

OK

$ .venv/bin/python -m unittest discover -s tests -p test_organization.py -v
test_bidder_real_placeholders_and_project_only_values (test_organization.OrganizationTests.test_bidder_real_placeholders_and_project_only_values) ... ok
test_blank_chapter_and_proof_comments_undo_and_downstream (test_organization.OrganizationTests.test_blank_chapter_and_proof_comments_undo_and_downstream) ... ok
test_manual_picks_relocate_and_undo_with_real_write_plan (test_organization.OrganizationTests.test_manual_picks_relocate_and_undo_with_real_write_plan) ... ok
test_missing_materials_and_explicit_selection (test_organization.OrganizationTests.test_missing_materials_and_explicit_selection) ... ok
test_real_word_draft_fills_aliases_and_marks_ai_section (test_organization.OrganizationTests.test_real_word_draft_fills_aliases_and_marks_ai_section) ... ok

----------------------------------------------------------------------
Ran 5 tests in 3.108s

OK

$ .venv/bin/python tests/fixtures/l3-w/test_w.py -k test_w7
test_w7_name_boundaries (__main__.TestW.test_w7_name_boundaries) ... ok
test_w7_picks_and_delivery (__main__.TestW.test_w7_picks_and_delivery) ... ok

----------------------------------------------------------------------
Ran 2 tests in 4.947s

OK
```

**审核修正完成，等待审核。**
