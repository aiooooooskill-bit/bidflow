# F4 · ⑥ 终稿页

2026-12-18，按本次指令给出的 F3 已审核通过这一前提执行。F4 已完成，等待审核。

**审核入口**　专用 DSH Web 的 `F4·审查与超期·603098` 和 `F4·日期通过·603098` 都停在 ⑥。可先对照[投标日期未通过](../../tests/fixtures/f4/web/01-审查与超期.png)和[三项自动通过](../../tests/fixtures/f4/web/05-展开自动与线下.png)。仅 `F4·独立确认·603098` 已确认，浏览器捕获到一次本项目的 `响应文件.docx` 下载。

依据为[任务书](F4-final-page.md)、[交互原型](../design/v3-interactive/index.html)的 `g6`、`checks`、`autoChecks`、`confirmChk`、`split` 以及[差异文档](../docs/UI-V2-GAP.md)第二节第 5、6 条。

## 三项自动检查

| 项目 | 数据来源与实际判断 |
| --- | --- |
| 版式 | [inspect_word](../../bid/delivery.py#L264) 读取已落盘的合一 Word。核对 Normal 样式的西文和东亚字体为宋体、小四 12 磅、标准字距、1.5 倍行距，以及各节 A4 纸张尺寸。 |
| 封面 | 同一函数读取首个分节符前的段落，核对项目名称和项目编号与 `out/facts.json` 一致。未确认读草稿，已确认读终稿。签字盖章仍由人核对。 |
| 投标日期 | [日期判断](../../bid/delivery.py#L290) 取与项目设置相同的 `build.bidder_info(pr)['日期']` 字段，按 `organization.bid_date` 校验。截止日取 [credentials.check_date(pr)](../../bid/credentials.py#L40)，原文链接用“递交截止时间”的 refs。两个日期按 YYYY-MM-DD 比较，早于或同日通过，晚于显示原因。截止日按今天估算、日期为空或日期无效时，显示原因并转为“你来勾”，不显示估算日。 |

[检查项与保存](../../bid/delivery.py#L311) 共用同一日期判断。自动项不能手勾，日期可重新自动判断后，之前的人工勾选不能覆盖自动结果。未实现原型其他自动判断。目录与页码由 [TOC 和 PAGE 域](../../bid/assemble.py#L566)生成，只在“分册与份数”说明。

[⑥ 响应](../../bid/delivery.py#L442) 增加 `manualReview` 和 `copies`。前者按 `review.current(pr, st)` 中的 `review.MANUAL` 计数，本轮没做审查时为 0。后者取 `volumes.page(pr)['plan']['copies']`，含用户调整的正本、副本及电子文档份数。留空数沿用原来的 `blanks || pending`，两者不相加。未改审查、回写、合册和自动保存流程。

## 页面和提醒

[AssemblePage](../preview/src/DeliveryPages.jsx#L492) 使用 [GateBar](../preview/src/GateBar.jsx)，⑥ 已确认时省去“下游步骤重跑”的提示。[LibraryDialog](../preview/src/LibraryUI.js#L55) 允许指定取消按钮文字。⑤ 仍用原关口、提醒卡片和补件操作，分册页与成品页未改。

- 总数为检查项加台账线下明细数，全选行不另计。保留原 `unchecked` 口径，摘要和确认框都减去自动失败数。超期副本共 10 项，自动通过 2 项，自动失败 1 项，人工已勾 1 项，剩余 6 项。
- [检查表](../preview/src/DeliveryPages.jsx#L397) 默认展示至多两项自动通过结果。未通过的项始终可见。台账可以全选、逐项展开，超过 30 条时分批展开。递交时间地点排在最后。依据沿用 `show` 和原文侧栏。
- 右栏依次为[分册与份数、合册下载、确认之后](../preview/src/DeliveryPages.jsx#L450)。当前合册计划中的分册文件及章节数用于反映合并和移章。未知份数显示“待确认”，0 份保留为 0。调整链接移到第一张卡，打开已有分册页。

| 提醒 | 改前来源与位置 | ⑥ 现在的呈现 |
| --- | --- | --- |
| 留空并批注 | `chapter_fills` 中的 `blanks` / `pending`，在检查项之间 | 左栏顶部，带“回 ④ 补填 ›” |
| 待人工核对 | ⑤ 本轮审查结论，⑥ 原先未展示 | 有记录才显示条数和“去 ⑤ 看 ›” |
| 残留内部编号 | [\_number_warnings](../../bid/delivery.py#L418) 扫描合一稿和分册，按章内位置合并 | 展开可见编号、文件和实际段号 |
| 主体名称 | [\_warnings](../../bid/delivery.py#L64) 调用 `pick.subject_warnings`，核对选用模块和展开稿 | “主体名称核对”一条，展开看各处主体名称与定位 |
| 其他主体 | 选用、补填、审查补件的 `other` | 单列所属主体和查看位置 |
| 过期 | 同一资料按项目核对日生成 `expired` | 单列有效期和位置，跨主体且过期的资料两处都提醒 |
| 暂停使用 | 归属、绑定、原件或确认状态变化的 `paused` | 展开可见停用原因和原位置 |
| 未匹配原件和缺件 | `unmatched` 涵盖③证明组、④原件位置、同页双面、发票、财报等 | 保留 O2 的“⑤ 判待投标人提供 / ③ 判无需原件”和 F3 的“③ 已决定留空”。展开明细后仍需点“查看依据”才显示模型原答 |
| 重选补件 | `hasReviewGroups` 和原 `ReselectProofs` 可操作条件 | 浅色横条上保留“回到 ⑤ 处理补件”，展开说明可看重选影响 |

[提醒区](../preview/src/DeliveryPages.jsx#L375) 没有提醒和可用补件操作时不渲染。[来源提醒](../preview/src/DeliveryPages.jsx#L122) 在⑥按类折叠，未改变各条的来源和定位。

## 测试命令和输出

在仓库根目录执行。测试临时文件位于本地 `tests/`。所有下列最终运行均退出 0。四个指定 Python 文件共 29 例，附加定向 Python 用例 10 例，按名筛选的客户端和宿主各 1 例。

```sh
export PYTHONDONTWRITEBYTECODE=1 TMPDIR="$PWD/tests/fixtures/f4/tmp" PYTHONPATH="$PWD:$PWD/tests"
.venv/bin/python -m unittest discover -s tests -p test_delivery.py -v
.venv/bin/python -m unittest discover -s tests -p test_review_fix4_auto3.py -v
.venv/bin/python -m unittest discover -s tests -p test_s1fix3b.py -v
.venv/bin/python -m unittest discover -s tests -p test_l2fix2.py -v
grep -rln "_assemble_page\|_items(\|inspect_word" tests/ --include='*.py'
```

| 日志 | 输出 |
| --- | --- |
| [test_delivery](../../tests/fixtures/f4/test_delivery.log) | Ran 17 tests，OK。含日期早、同日、晚、缺值、无效、截止日不定、恢复自动判断、审查与跳过、份数解析和保存。 |
| [test_review_fix4_auto3](../../tests/fixtures/f4/test_review_fix4_auto3.log) | Ran 4 tests，OK |
| [test_s1fix3b](../../tests/fixtures/f4/test_s1fix3b.log) | Ran 2 tests，OK |
| [test_l2fix2](../../tests/fixtures/f4/test_l2fix2.log) | Ran 6 tests，OK |

[改动前的 grep 结果](../../tests/fixtures/f4/grep.log) 共 53 个文件。18 个当前文件按调用点运行，另 35 个是 `base`、`baseline`、`base-bid`、`engine-before`、`retry-base`、`node-workspace` 中的历史代码、旧测试副本或专门断言加载旧引擎的 `before.py`，未重复运行旧版本。

```sh
.venv/bin/python tests/fixtures/l3-1-fix3/test_fix3.py -k test_no_originals_and_actual_gap -v
.venv/bin/python tests/fixtures/l3-1-fix3/verify.py reminders 烟 沪旧 撮一 撮二
.venv/bin/python tests/fixtures/l3-1-fix4/test_fix4.py -k test_fixed_replay -v
.venv/bin/python tests/fixtures/f4/page4.py
.venv/bin/python tests/fixtures/l3-1-fix5/test_fix5.py -k test_e_pick_retry_and_unanswered -k test_three_rejections -k test_review_selected_and_warnings
.venv/bin/python tests/fixtures/l3-1-fix6/test_fix6.py -k test_f_saved_word_and_chapter -k test_originals_f_submit_and_render -k test_manual_choice_then_restore
.venv/bin/python tests/fixtures/l3-w/test_w.py -k test_w7
.venv/bin/python tests/fixtures/f4/audit.py
```

- [fix3](../../tests/fixtures/f4/fix3.log) 1 例通过。[verify.py](../../tests/fixtures/f4/verify3.log) 在原脚本抽出提醒核对，限制为四组各两份已保存答卷，⑤⑥的缺件一致。
- [fix4](../../tests/fixtures/f4/fix4.log) 1 例通过，覆盖 `fixed.py` 的 `report`。[page4.py](../../tests/fixtures/f4/page4.py) 用临时项目直接调用 `page.py empty` 和 `page.py saved`。[输出](../../tests/fixtures/f4/page4.log) 中⑤ 48 条、⑥ 25 条与旧基准仅位置中的关口编号不同。
- [fix5](../../tests/fixtures/f4/fix5.log) 3 例、[fix6](../../tests/fixtures/f4/fix6.log) 3 例、[W7](../../tests/fixtures/f4/w7.log) 2 例通过。首跑发现旧渲染测试把③两处“未作答”累加，且在④默认折叠的已处理原件中查找文字。已在原文件分别核对两处各 8 条，并通过原件定位显示已处理行。⑥的 9 条无效原答仍逐字核对，另验“查看依据”。
- [audit.py](../../tests/fixtures/f4/audit.py) 仅准备临时测试数据并调用原有 Python 文件。目录名含 `desktop` 的 9 个脚本均为离线取数，没有启动桌面端。五个 `notices.py` 对照的原件缺口分别为 24、26、28、30、40 条，两页一致。`control.py` 核对财报选页，`format_case.py` 核对两处无效原答，两个 `word_numbers.py` 在副本重新合册后核对独立内部编号，均为 0。[完整输出](../../tests/fixtures/f4/audit.log)
- 上述会写固定项目名的专项改用临时项目。旧 g 夹具的原件任务缺少现行 `caseRows`，原测试改用当前 `fix.holes_tasks` 生成题目，仍断言条目完全一致。用本地历史对照输入还原两处页码后，由原脚本注入两处错误。本次未请求模型。

```sh
export WS="$PWD/tests/.dsh-web/workspace"
export BIDFLOW_PROJECTS="$WS/projects" BIDFLOW_LIBRARY="$WS/library"
export BIDFLOW_WIKI="$WS/wiki" BIDFLOW_EVAL="$WS/eval" BIDFLOW_PENDING="$WS/pending"
(
  export WS="$(mktemp -d "$TMPDIR/expiry.XXXXXXXX")"
  mkdir "$WS/projects"
  cp -R "$BIDFLOW_PROJECTS/F0·上海银行" "$WS/projects/"
  BIDFLOW_PROJECTS="$WS/projects" .venv/bin/python tests/fixtures/f1/expiry.py
)
npm --prefix plugin/preview run build
node --test --test-name-pattern='⑤⑥分册静态渲染' plugin/bidflow/test/client.test.mjs
node --test --test-name-pattern='⑤⑥与分册' plugin/bidflow/test/host.test.mjs
```

[F1 过期回放](../../tests/fixtures/f4/expiry.log) 输出 `picks_page 2 / fill_page 1 / _assemble_page 2`。[构建](../../tests/fixtures/f4/build.log) 生成 `plugin/bidflow/client.js`，13,877,860 字节。[客户端](../../tests/fixtures/f4/client.log) 和 [宿主](../../tests/fixtures/f4/host.log) 各 pass 1、fail 0。客户端覆盖关口、确认框、提醒类别和收起、空提醒、表格状态、台账全选、分册调整与下载。宿主沿用固定归组答卷，核对自动项、勾选限制、份数、确认和下载。

## 专用 DSH Web 验证

首次检查 3080 无监听，从仓库根目录运行 `./tests/dsh-web.command`。代码变化后核对父子命令、工作目录、DSH_HOME、五个数据目录和监听地址，停止本轮启动的进程，确认端口释放再用同一命令启动。最后一轮由 35237 切换到 37750，始终使用 `127.0.0.1:3080`。[进程核对记录](../../tests/fixtures/f4/instance.log)

[固定状态准备](../../tests/fixtures/f4/prepare.py) 只复制 F2 测试项目，写入固定审查结论和勾选，生成草稿后停在⑥。跨主体样本借用测试库既有的 F2b 模拟主体和 F1 模拟证书，没有修改资料库。独立确认副本只保留一章，用于验证无提醒和确认下载。[准备输出](../../tests/fixtures/f4/prepare.log)

```sh
.venv/bin/python -B tests/fixtures/f4/prepare.py
# 下列每次浏览器运行从标准输入接收专用实例启动时的本地地址，日志不保存会话凭据。
node tests/fixtures/f4/web.mjs late
node tests/fixtures/f4/web.mjs passed
node tests/fixtures/f4/web.mjs word
node tests/fixtures/f4/web.mjs confirm
.venv/bin/python -B tests/fixtures/f4/check.py
```

| 场景 | 实际结果与截图 |
| --- | --- |
| [审查与超期](../../tests/fixtures/f4/web-late.log) | [① 提醒和失败行](../../tests/fixtures/f4/web/01-审查与超期.png) 显示留空 2 处、待人工核对 1 条、其他主体、过期、暂停及缺件，投标日期 9 月 23 日晚于 9 月 22 日。[② 确认框](../../tests/fixtures/f4/web/02-确认框.png) 点“回去勾”后未发 gate 请求，没有终稿。[③ 展开提醒和依据](../../tests/fixtures/f4/web/03-展开提醒与依据.png) 先展开类别，再点击查看依据才出现原答。④、⑤和分册链接均已打开核对并返回⑥。 |
| [同日通过](../../tests/fixtures/f4/web-passed.log) | [④ 默认两项自动通过](../../tests/fixtures/f4/web/04-日期通过默认.png)、[⑤ 展开自动项和台账](../../tests/fixtures/f4/web/05-展开自动与线下.png)、[⑥ 截止日依据](../../tests/fixtures/f4/web/06-招标文件依据.png)。9 月 22 日当天通过，原文定位到第 10 页并高亮。 |
| [独立确认](../../tests/fixtures/f4/web-confirm.log) | [⑦ 无提醒](../../tests/fixtures/f4/web/07-无提醒.png) 没有提醒容器。点“仍然确认”只发出一次 `gate 6`，状态为 `confirmed`，浏览器下载事件的项目与文件名均匹配。[⑧ 已确认并触发下载](../../tests/fixtures/f4/web/08-已确认并下载.png) 主按钮变为“下载终稿”。验证止于下载触发。 |
| [Word 预览](../../tests/fixtures/f4/web-word.log) | [⑨ 侧栏预览 Word](../../tests/fixtures/f4/web/09-侧栏预览Word.png) 显示草稿封面、日期与目录。测试脚本初次拦下预览所需的只读 `viewPath`，补入当前副本的读取范围后复验通过。 |

[校验记录](../../tests/fixtures/f4/check.log) 显示两份 F2 项目和测试实例的资料库、wiki、eval 目录前后 SHA-256 一致。未运行 suites.sh、全流程或模型，未改实例通道和密钥，未操作权限弹窗。已有项目只读，未改真实数据，未增加依赖。测试和证据仅留本地，未暂存或提交 Git。

**停在 F4，等待审核。**
