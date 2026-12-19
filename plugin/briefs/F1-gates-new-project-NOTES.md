# F1 建项设置和六个关口

## 删除前的编号和依赖清单

改代码前执行下列检索。[原始清单](../../tests/fixtures/f1/before.txt)保留文件、行号和原文。另核查直接比较数字的 gate、advance、case、命令行参数和文案键。历史任务书、说明文档、设计稿保留原记录，打包文件由源代码重建。

```sh
grep -rnIE --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=__pycache__ --exclude=client.js --exclude='*.map' 'gates|_gate|关口|[①②③④⑤⑥⑦]|\bprep\b|run_prep|GATES|gateList' bid/ plugin/ tests/*.py tests/fixtures/wiki
```

| 删除前位置 | 改法 |
|---|---|
| bid/flow.py STEPS 的 prep、相邻步骤生成的 DEPENDENCIES、GATES | 删除 prep，sections 直接依赖 assign。① views、② assign 不动，③ pick、④ holes、⑤ group、⑥ assemble。 |
| bid/build.py run_prep | 删除准备步骤，日期在建项时落盘。 |
| bid/organization.py bidder_page、_can_reselect、require_reselect、_edit_bidder、command 与操作记录 | 删除 prep 就绪与投标人关口判定，改为项目设置和修改时重新选材。 |
| bid/engine.py pass_gate 和 bid/cli.py agent-version | 删除关口确认代表及版本参数，建项和改选直接校验并确认。 |
| bid/rerun.py reset_steps | 删除 prep 回退时清除确认时间及恢复旧 meta 的逻辑。 |
| bid/credentials.py last_selection、selected_agent，bid/build.py bidder_context，bid/originals.py representatives | 删除关口预选路径，按项目已确认的选择读取。保留 L3-2a 核对日。 |
| bid/project.py、engine.py | 必停改为 ④⑥，默认六关。补填决定审查、归组失败强停、跳过审查、终稿确认分别改为 ④⑤⑤⑥。 |
| bid/review.py、delivery.py、rerun.py、assemble.py | 审查保存和自动处理改 ⑤，终稿确认和导出改 ⑥，重选补件从 ⑥ 回 ⑤。 |
| bid/delivery.py、originals.py、placement.py、pick.py、written_pages.py | 更新 O2 冲突提醒、原件来源、选材及补填提示，投标人改指项目设置。 |
| plugin/bidflow/host 下 tools、notices、workflow、projects、files、uploads 和 index.js | 工具分派、通知、参数边界、终稿下载和建项设置同步。 |
| plugin/preview/src 下 client-main、OrganizationPages、WrittenPages、DeliveryPages、GrowthPage、FilePages、OutlinePage、Originals、SubjectControls、LibraryPages、Representatives、ProfilePage 和语言表 | 删除 prep 进度行和投标人关口，改为独立项目设置。更新关口条、动作、统计和跨页提示。 |
| tests/test_files_lots.py 与 test_review_fix4_auto3.py 等、plugin/bidflow/test | 删除 run_prep 调用和预选测试，核对建项继承、改选及新编号。 |
| bid/wiki_review.py STEP_INFO、plugin/preview/src/WikiPage.js | 章节分节和资料选用对应③，写作、检查和占位核对对应④，审查和归组对应⑤，合册对应⑥。资料库没有关口，不显示空编号。 |
| bid/engine.py 的状态读取，bid/interpret.py、outline.py、growth.py、written_pages.py、delivery.py、organization.py | 删除旧状态迁移及其返回标记，调用方直接读取当前状态。没有转换存量项目。 |
| plugin/preview/src/OriginalPositions.jsx 和 organization.css | 同名预填指向③，终稿提醒指向⑥。删除投标人关口专用样式。 |

## 实现和边界

- [流程定义](../../bid/flow.py)有 18 步，默认停靠列表包含 1 至 6。④、⑥强制确认，④默认直接合册，只有主动选择审查才执行审查步骤。勾选⑤表示执行审查时停下处理结论。归组失败和从⑥重选补件仍会停在⑤。[关口测试](../../tests/test_shell.py)同时核对步骤依赖、知识页编号、必停和可选审查。
- [建项](../../bid/lots.py)以 `confirm-lots` 为确认点。`init` 只暂存上传文件。主体、代表必选，委托时按资料库版本核对。确认后 `meta.json` 保存 `bidder` 和包含 `owner`、`id`、`confirmed_at` 的 `representative`。亲签用明确的 `id = 不委托`，其余代表还保存证件版本。投标日期初值只取 F0 核验后的截止日，允许修改、清空。识别失败留空可填。① 产出 facts 不回写日期。L3-2a 的 `credentials.check_date` 保持原样。
- 新建子项目时同一份设置和 `bidder.md` 分别写到父项目、各包。这样保留各包独立改选和原有同主体首次填写日期的共用规则。设置页通过 [organization.command](../../bid/organization.py) 确认有效代表，在已有选材的情况下变更主体或代表，会将选材及下游产出移入历史，从 pick 重选。相同选择或只改日期不触发重选。后来在设置页修改日期会清掉④里同名旧值，避免覆盖新日期。
- [客户端](../preview/src/client-main.js)在新建页、项目设置复用 [ProjectFields](../preview/src/OrganizationPages.js)。[宿主](../bidflow/host/uploads.js)传递三项、版本和关口设置，F0 的答卷仍与上传批次绑定。保留已选包确认流程。
- [原件和交付](../../bid/delivery.py)中 O2 冲突提示为“⑤ 判待投标人提供；③ 判无需原件”。审查可选，终稿可从⑥回⑤重新处理补件。

## 亲签、留空和 Word 批注

1. [credentials.py](../../bid/credentials.py) 只取项目确认的代表。亲签时 [build.py](../../bid/build.py) 明示签署方式，剔除代表值及别名。[fix.py](../../bid/fix.py) 不让占位核对代填，正文和表格在 [fill_tables.py](../../bid/fill_tables.py) 保留字面占位并标为主动留空。法定代表人照常取值。
2. [originals.py](../../bid/originals.py) 不产生授权代表身份证候选。[pick.py](../../bid/pick.py) 跳过独立的代理人身份证证明组，[placement.py](../../bid/placement.py) 在出题、核定、渲染时跳过代理人专用身份证位置，保留原编号和法定代表人位置。授权委托书仍在目录和成稿中，不为代理人列缺件。
3. [review.blank_unhandled](../../bid/review.py) 把未处理的审查组记为留空，合册的 `_review_comments` 读取这些决定。亲签由项目设置确定，跳过审查也必须批注，因此直接复用 [合册的 _annotate_blanks](../../bid/assemble.py) 及 Word 原生批注，在授权委托书章、节标题写“本项目由法定代表人亲自签署，不委托代理人”，抑制代表栏的一般催填批注。没有虚构审查组。
4. [固定用例](../../tests/test_review_fix4_auto3.py) 检查 Word 正文和批注 XML，覆盖独立章和组合模板首节、法定代表人姓名和号码、代表正文和表格占位、原件候选与缺件。另测重跑保留已确认代表、变更后重选及无效修改不破坏原选材。

## wiki 发布稿

只改了本地夹具的以下五页。复查 34 份 Markdown 没有 ① 至 ⑦，逐份比对发布稿与夹具内容相同。[逐句理由](../../tests/fixtures/f1/wiki-drafts/改动理由.md)随稿交 Claude 发布。真实 wiki 未改。

| 发布稿 | 去掉编号后的说法 |
|---|---|
| [写作／已给出的值与占位](../../tests/fixtures/f1/wiki-drafts/写作/已给出的值与占位.md) | 以本项目设置的投标人为准，取本项目所选人员，终稿时按使用位置提示。历史条目改称当时预选。 |
| [写作／占位判断](../../tests/fixtures/f1/wiki-drafts/写作/占位判断.md) | 本项目所选的授权代表。 |
| [文件／分包识别](../../tests/fixtures/f1/wiki-drafts/文件/分包识别.md) | 各包项目设置中的选择。 |
| [审查／审查结论](../../tests/fixtures/f1/wiki-drafts/审查/审查结论.md) | 资料选用时已选用。 |
| [组织／资料选用](../../tests/fixtures/f1/wiki-drafts/组织/资料选用.md) | 在补填时核对。 |

## 定向测试和构建

所有原有测试原地修改。Python 只跑任务书所列 16 个文件和直接覆盖建项与继承的 test_files_lots。test_interpret 按任务书复跑。另在 test_wiki_growth 仅同步一处 `_read_state` 取值，未跑该文件。JS 使用原有固定答卷和本地夹具，按用例名筛选。

```sh
export WS="$PWD/tests/.dsh-web/workspace" F1="$PWD/tests/fixtures/f1"
export TMPDIR="$WS/F1/tmp" PYTHONDONTWRITEBYTECODE=1
export BIDFLOW_PROJECTS="$WS/projects" BIDFLOW_LIBRARY="$WS/library"
export BIDFLOW_WIKI="$WS/wiki" BIDFLOW_EVAL="$WS/eval" BIDFLOW_PENDING="$WS/pending"
for n in delivery engine files_lots interpret l2fix2 l2fix3 l2fix4 library organization outline review_unhandled review_fix4_auto3 s1fix2 s1fix3 s1fix3b shell written; do
  .venv/bin/python -m unittest discover -s tests -p "test_$n.py" -v > "$F1/$n.log" 2>&1
done
node plugin/preview/build.mjs
ln -s "$PWD" "$WS/F1/repo"
BIDFLOW_TEST_REPO="$WS/F1/repo" node --test --test-name-pattern='上传创建|引擎超时|先读 Word|Host 和工具|目录 RPC|项目设置和③ RPC|④、成品|⑤⑥与分册|多文件分包|旧格式魔数|会话通知|分包只通知|表格产出' plugin/bidflow/test/host.test.mjs
BIDFLOW_TEST_REPO="$WS/F1/repo" node --test --test-name-pattern='按创建月份|插件主页面|资料库只显示|知识库、一同成长|④补填|⑤⑥分册|新建、改归属' plugin/bidflow/test/client.test.mjs
unlink "$WS/F1/repo"
```

沿用测试入口的 BIDFLOW_TEST_REPO，临时路径链接用于维持宿主测试对仓库与临时目录的隔离判断，已移除。构建输出为 `plugin/bidflow/client.js`，13,861,469 字节。Python 共 143 项通过。宿主 [13 项通过](../../tests/fixtures/f1/host.log)，客户端 [7 项通过](../../tests/fixtures/f1/client.log)，均为 0 失败。

| Python 原始输出 | 结果 |
|---|---|
| [test_delivery.py](../../tests/fixtures/f1/delivery.log) | Ran 14 tests in 23.699s · OK |
| [test_engine.py](../../tests/fixtures/f1/engine.log) | Ran 14 tests in 2.912s · OK |
| [test_files_lots.py](../../tests/fixtures/f1/files_lots.log) | Ran 24 tests in 1.661s · OK |
| [test_interpret.py](../../tests/fixtures/f1/interpret.log) | Ran 6 tests in 0.958s · OK |
| [test_l2fix2.py](../../tests/fixtures/f1/l2fix2.log) | Ran 6 tests in 1.339s · OK |
| [test_l2fix3.py](../../tests/fixtures/f1/l2fix3.log) | Ran 11 tests in 1.613s · OK |
| [test_l2fix4.py](../../tests/fixtures/f1/l2fix4.log) | Ran 5 tests in 0.707s · OK |
| [test_library.py](../../tests/fixtures/f1/library.log) | Ran 9 tests in 1.478s · OK |
| [test_organization.py](../../tests/fixtures/f1/organization.log) | Ran 3 tests in 2.232s · OK |
| [test_outline.py](../../tests/fixtures/f1/outline.log) | Ran 12 tests in 1.422s · OK |
| [test_review_unhandled.py](../../tests/fixtures/f1/review_unhandled.log) | Ran 3 tests in 0.266s · OK |
| [test_review_fix4_auto3.py](../../tests/fixtures/f1/review_fix4_auto3.log) | Ran 4 tests in 0.612s · OK |
| [test_s1fix2.py](../../tests/fixtures/f1/s1fix2.log) | Ran 11 tests in 1.833s · OK |
| [test_s1fix3.py](../../tests/fixtures/f1/s1fix3.log) | Ran 4 tests in 0.413s · OK |
| [test_s1fix3b.py](../../tests/fixtures/f1/s1fix3b.log) | Ran 2 tests in 1.558s · OK |
| [test_shell.py](../../tests/fixtures/f1/shell.log) | Ran 7 tests in 0.515s · OK |
| [test_written.py](../../tests/fixtures/f1/written.log) | Ran 8 tests in 11.616s · OK |

## 专用 DSH Web 核验

复用专用实例 `127.0.0.1:3080`，开始和结束检查均为原进程 2909。浏览器打开该实例的 bidflow。未重启、未换端口，未改模型通道或密钥。仅使用 `tests/.dsh-web/workspace/` 下的样本和新建测试副本。

**分包确认采用分段核验。** 已运行的宿主进程仍使用 F0 代码，页面和 Python 已能读到 F1。网页重新上传会触发 F0 模型识别。按不调用模型的限制，没有在浏览器中重新上传并点击确认分包。网页上传至分包确认的整段联动尚未实证。改动后的 `confirmLots` 参数和校验由宿主定向测试覆盖。

- [分包脚本](../../tests/fixtures/f1/lots.mjs)使用实际 `createEngine.importFiles`，读取工作区的 XX 银行撮合 Word、Excel 副本及 [F0 固定答卷](../../tests/fixtures/f0/XX银行撮合.json)。后端重新核对原文和答卷，识别为 2 包、0 待定，截止为 2026-08-06 09:30。选包 1 和 2，父子三份设置均为杭州同花顺数据开发有限公司、不委托、2026-08-06。[确认回执](../../tests/fixtures/f1/lots.log)。
- [浏览器核验](../../tests/fixtures/f1/web.mjs)在该 Web 实例中实际保存包 1 的代表，关页重开复核，并查看包 2。父项目和包 2 仍为不委托。两子项目都处于暂停状态，只有 parse 完成。[改选后落盘记录](../../tests/fixtures/f1/after-settings.json)。
- 过期核验使用上海银行副本的原文和解析结果，新建 [到期核对夹具](../../tests/fixtures/f1/expiry.py)，写入固定状态、选材和原件位置，未实际运行解读或合册。模拟证书有效期到 2026-09-21，投标日期 2026-09-20，递交截止日 2026-09-22。③④⑥ 均有“递交截止日（2026-09-22）前已过期”。截止日无法确定的“按今天判断”分支由 test_s1fix2 覆盖。
- 模拟代表甲和模拟证书只在专用测试工作区资料副本里创建，用本地固定图片和答卷，原有项目只读。

| 浏览器截图 | 核对内容 |
|---|---|
| [01 新建](../../tests/fixtures/f1/web/01-建项.png) | 三项设置，选择法定代表人亲签，④⑥锁定，审查可选。未上传时日期为空。 |
| [02 关口](../../tests/fixtures/f1/web/02-关口.png) | 只读查看 P2 浦发副本，共六关，⑤标注可选，项目设置独立。 |
| [03 资料](../../tests/fixtures/f1/web/03-资料.png) · [04 补填](../../tests/fixtures/f1/web/04-补填.png) · [05 终稿](../../tests/fixtures/f1/web/05-终稿.png) | 三个页面按递交截止日提示过期。 |
| [06 分包列表](../../tests/fixtures/f1/web/06-分包列表.png) · [07 包 1 继承](../../tests/fixtures/f1/web/07-包1继承.png) | 确认后的两包和包 1 初始设置。 |
| [08 包 1 保存](../../tests/fixtures/f1/web/08-包1改选.png) · [09 包 1 重开](../../tests/fixtures/f1/web/09-包1重开.png) · [10 包 2 未变](../../tests/fixtures/f1/web/10-包2保持.png) | 包 1 已选模拟代表甲，包 2 保持亲签，日期不变。 |

未跑 suites.sh 或全流程，未调用模型，未操作权限弹窗，未迁移已有项目，未改真实资料库、评测目录或真实 wiki。测试和证据只保留本地，未暂存或提交 Git。等待审核。
