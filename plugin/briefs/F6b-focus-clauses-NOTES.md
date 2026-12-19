# F6b · ① 总览重点提示

2026-12-18，按本次指令给出的 F6a 已审核通过前提执行。完成开发及指定验证，等待审核。未发布 wiki，未提交 Git。

[重点提示和基本概况](../../tests/fixtures/f6b/web/02-重点提示和基本概况.png) · [付款依据](../../tests/fixtures/f6b/web/04-付款依据.png) · [成果归属依据](../../tests/fixtures/f6b/web/05-成果归属依据.png) · [发布稿及理由](../../tests/fixtures/f6b/wiki-drafts/改动理由.md)

**审核时请先看三处风险。** 上海银行的违约提示把通用保证金条款当成了项目要求。嘉兴的付款提示遗漏验收前提，违约提示也没覆盖外包服务水平协议的扣罚。P2 浦发的概况漏掉免费延长服务期的条件，混入签署合同的期限。三道重点提示题都一次通过程序核对，判断内容仍须对照原文。未手工改写实测答卷或卡片。

## 范围与发布

- [任务书](F6b-focus-clauses.md)与[原型](../design/v3-interactive/index.html)的 FOCUS、overview 是本片依据。采用用户指定的五项，服务期和限价只在基本概况展示。重点提示不接入台账、标注、写作或审查。
- 测试 wiki 新增[解读/重点提示](../../tests/fixtures/wiki/解读/重点提示.md)，页头为 `steps: [focus]`。表内维护检索词、关注和正常的判断条件，区分现场开标与驻场、项目款与代理费、成果转让与一般保密约定。
- [项目概况字段](../../tests/fixtures/wiki/解读/项目概况字段.md)原页未单列服务期说明，新增一句要求合并续签、续约或续期条件。另补履约保证金的适用性、金额、形式、提交和退还条件。程序在 [FACT_FIELDS](../../bid/steps.py) 的投标保证金之后加入履约保证金，共 17 项。两种保证金在页面分别显示，未找到时可搜原文。其余字段及候选口径未改。
- [重点提示发布稿](../../tests/fixtures/f6b/wiki-drafts/解读/重点提示.md)与[概况字段发布稿](../../tests/fixtures/f6b/wiki-drafts/解读/项目概况字段.md)均与测试页逐字节一致。待 Claude 审核、用户确认后由 Claude 发布。真实 wiki 和专用实例工作区 wiki 均未写入。新运行出题需要生效的重点提示页，缺页会明确报错。未发布时，知识库链接显示对应页面尚未发布。
- 流程增加了必需的 `focus` 步骤。按约束未迁移已存项目，也未增加旧状态兼容逻辑。缺该步骤的旧 state.json 无法由新引擎完整读取，审核请使用本次新副本。测试夹具只在临时副本中设置步骤状态。

## 出题、交卷与关口

[focus.py](../../bid/focus.py) 通过 [wiki.for_step](../../bid/wiki.py) 读取生效的“解读/重点提示”四列表格，按表格顺序出题和保存。没有内置关注清单。

1. 对检索词和所有原文单元执行 Unicode NFKC 归一并去掉空白。检索不依赖标注，包括“无”。候选按命中的词长之和排序，带金额、比例、期限或人数等数字加 3，同分按原文顺序。以命中和前后各 1 单元为完整窗口，去重后每项最多 12 单元，恢复原文顺序。取满后可能遗漏低排名条款。
2. 无命中时直接生成未提及，`automatic=true`，不进入题面。其余项附对应口径行、编号和原文，按项合题，加入下一项超过 16,000 字符时另开一题。单项先按可用预算选完整窗口。若没有任何一个命中窗口能完整放下，明确提示切段过长，避免误报未提及。重点提示不发送全文前缀。
3. 逐行核对四列、项名、本题各项恰好一次、三种状态、非空结论和本项候选编号。关注、正常均须有依据。候选无关可答未提及并留空依据，`automatic=false`。错误沿用引擎整题重问，保留候选及人工意见，最多 3 次含首问。耗尽按原引擎记为任务放弃，步骤结束并显示失败，不发布部分卡片或展示过期结果。成功写 `out/focus.json`，每项包含 name、status、summary、refs、automatic。程序核对引用范围，不判断引用是否足以支持结论。
4. [流程清单](../../bid/flow.py)共 19 步。focus 只依赖 parse，views 仍只依赖 facts 和 ledger。[引擎](../../bid/engine.py)把 ① 继续挂在 views，另检查 focus 完成。自动放行也须等两者完成才能进入目录。[仅解读运行范围](../../bid/runner.py)包含 focus。[重跑](../../bid/rerun.py)按数据依赖回退，单跑 focus 只归档其题、答和 JSON，目录和后续产出不失效。复测在 ④ 重跑后仍停 ④。
5. [解读操作](../../bid/interpret.py)复用单份重做、意见待审和继续重做。下拉框增加“重点提示”，共 10 个选项。九份原解读的已看计数不变。重做 focus 不生成 Markdown，不更新其他解读。已同步 [STEP_INFO](../../bid/wiki_review.py)、[进度页及重做入口](../preview/src/client-main.js)、[知识库步骤](../preview/src/knowledge-locale.js)和[页面选中定位](../preview/src/WikiPage.js)。
6. [总览卡片](../preview/src/InterpretViews.jsx)使用[解读页样式](../preview/src/interpret.css)和现有颜色变量。标题显示关注数，未提及项显示已全文检索，其余复用原文位置链接。等待中、识别中和失败分别显示状态。

## 评分表复核

[scoring.py](../../bid/scoring.py) 按去空白后的列名定位因素、分值、可选分项及标准列，支持评审因素、评分因素、评审项目、评分项目，分项或评分项，以及含标准、说明、细则的列。多表逐张处理，无法对齐时返回 null。有分项列取其名称。仅因素合并时各行独立计分，分值也合并时按组只计一次。

| 夹具 | 与原表逐行对照 |
| --- | --- |
| P2浦发 | U0123–U0132，8 个因素、9 个分项。综合实力 3、同业案例 12、数据服务解决方案 10、数据对接时间 5、业务连续性要求 10、实施要求 10、数据共享范围 4、增值服务 6。表内合计 60。U0128 数据更新频率与 U0129 数据问题处理各 5，原表仅合并了因素名。 |
| 上海银行 | 保持 F6a 结果。5 个表内因素共 60 分，9 个评分项中 3 客观、6 主观。表外报价最高 40 分，合计 100。 |
| 嘉兴 | U0884 是 3 列页码索引表头，后续数据 5 列，缺少可靠标准列。返回 null，保留逐条展示。 |

## 本地 Qwen 实测

仅使用 `127.0.0.1:8000` 上的 `ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF:IQ3_XXS`，temperature 0，reasoning_effort low。运行 [qwen.py](../../tests/fixtures/f6b/qwen.py) 的 facts、focus 两组，每项目每指定步骤只运行一次，共 5 次请求。facts 使用原出题、全文前缀和原核对函数。focus 只调度该步，走实际租题、提交和落盘，不调度其他步骤。所有项目均在 `tests/.dsh-web/workspace/projects/` 的新副本中。上海银行、P2 的其他解读文件沿用夹具，未重新运行 views。嘉兴仅有解析与角色资料，未补跑标注、台账或概况。

| 重点提示 | 初始题面字符数 | 请求耗时 | 重问 | 五项候选数，按清单顺序 | 原始答卷与依据 |
| --- | ---: | ---: | ---: | --- | --- |
| 上海银行 | 5,700 | 12.24 秒 | 0 | 12、11、12、9、9 | [答卷](../../tests/fixtures/f6b/qwen/上海银行/focus-01/answer.txt) · [逐项原文](../../tests/fixtures/f6b/qwen/上海银行/原文核对.md) |
| 嘉兴 | 4,908 | 6.39 秒 | 0 | 11、12、12、10、12 | [答卷](../../tests/fixtures/f6b/qwen/嘉兴/focus-01/answer.txt) · [逐项原文](../../tests/fixtures/f6b/qwen/嘉兴/原文核对.md) |
| P2浦发 | 12,421 | 15.86 秒 | 0 | 12、12、12、12、12 | [答卷](../../tests/fixtures/f6b/qwen/P2浦发/focus-01/answer.txt) · [逐项原文](../../tests/fixtures/f6b/qwen/P2浦发/原文核对.md) |

三个项目均有五项命中，上海银行的驻场为模型判断未提及。无命中直判由固定用例覆盖。[运行日志](../../tests/fixtures/f6b/focus.log)与各项目目录保留题面、候选、请求参数、耗时、核对结果及 JSON。以下结论为对本次原文和答卷的核对。

### 上海银行 · 2 项关注

| 关注项 | 答卷 | 核对 |
| --- | --- | --- |
| 驻场要求 | 未提及 | 正确。U0092、U0186–U0190 为踏勘，U0327 为参加磋商，未见履约常驻要求。 |
| 付款条件 | 关注 | 正确。U0131 每服务半年、收到合规专票后 30 个工作日内付年度服务费的 50%，还需提示付款及开票，可要求在上海银行开结算账户。 |
| 违约与扣款 | 关注 | 部分错误。U0388 拒签取消资格、超额损失赔偿值得留意。U0273、U0391 是通用条款，U0102 勾选无需磋商保证金，U0130 勾选不提供履约保证金。这两处专用条款未进入本项候选，不能断言本项目实际会没收保证金。U0943 的代理费逾期扣除也未覆盖。 |
| 源代码/成果归属 | 正常 | 正确。U0180 限制采购人使用未成交供应商的技术成果，需事先书面同意，未见交付源代码或成果转让要求。 |
| 知识产权 | 正常 | 核心判断正确。U0153 要求合法权利及不侵犯第三方权利。答卷还写到商业秘密保密，该点直接依据是 U0181，答卷仅列 U0153、U0180，引用不完整。 |

### 嘉兴 · 3 项关注

| 关注项 | 答卷 | 核对 |
| --- | --- | --- |
| 驻场要求 | 关注 | 正确。U0506、U0513–U0514 要求 7×24 支持，工作时间外突发故障 6 小时内到场，工作时间 10 分钟响应、30 分钟恢复、2 小时提交报告。关注点是限时到场。 |
| 付款条件 | 正常 | 判断偏乐观。U0270 确有签约且满足数据使用条件后 15 个工作日内付款。U0293–U0295 还涉及发票、验收单和拒付权，U0500 指向合同通用条款。U0293 未入候选，U0295 已入但未被采纳，应提示核对付款前提。 |
| 违约与扣款 | 关注 | 判断正确，有遗漏。U0426–U0429 逾期每日和错误率触发每次均为对应金额 0.2%，因自身原因终止为未履行金额 30%。未选入附件五 U0706–U0709 的当月服务费 10%、25%、50% 分档退还及 U0711 纪律违规扣罚。 |
| 源代码/成果归属 | 正常 | 未发现强制交源码或转让成果的结论正确。U0360、U0361、U0371 只说明原始数据权属、保密定义和交付要求，未明确项目成果权属。按本页口径标“未提及”更准确。 |
| 知识产权 | 关注 | 正确。U0428 包含直接损失、预期利益、维权费用等，U0437 保留乙方既有产权，U0438 规定侵权全部责任及严重时解除权。“无上限”应理解为所引条款未写明上限。 |

### P2浦发 · 4 项关注

| 关注项 | 答卷 | 核对 |
| --- | --- | --- |
| 驻场要求 | 正常 | 正确。U0421 允许按需建立驻场或远程机制，U0429、U0431 也允许远程处理与培训。 |
| 付款条件 | 关注 | 核心正确。U0199 供数稳定和期满分别支付 50%，U0304–U0305 开票后 60 个工作日，尾款还需基本满意及以上。U0306 涉及暂停付款。答卷省略了原厂下单证明的“如涉及”，合同模板的适用选项也需复核。 |
| 违约与扣款 | 关注 | 核心正确。U0127 对接延期每天扣合同总金额 10%，U0370 资质丧失影响履行时按已付服务费 20%，U0386 一般违约按服务费用总额 20%，U0388 可优先抵扣。答卷对 U0370 的履行影响前提有所简化。 |
| 源代码/成果归属 | 关注 | 正确。U0336–U0337、U0360 规定甲方加工的新成果归甲方，既有权利不转移，服务期满后仍可加工。U0507 属源代码安全保护。 |
| 知识产权 | 关注 | 核心正确，条件不全。U0354、U0359 要求乙方自费抗辩及赔偿，U0355–U0356 尚有及时通知与抗辩控制条件。U0361 的 100% 上限仅适用于特定非项目用途的擅自使用条款。 |

### 概况两次实测

[运行日志](../../tests/fixtures/f6b/facts.log) 中两题各收齐 17 项，无重问。按固定夹具原 facts 对比，未额外调用模型建立基线。其余 15 项排除服务期和新增的履约保证金。文字变化统计包括措辞、标点与内容变化，不能据此单独归因于本次口径修改。

| 项目 | 题面字符数，全文前缀加字段题 | 耗时 | 核对结果 |
| --- | --- | ---: | --- |
| 上海银行 | 72,529 + 30,054 | 41.99 秒 | U0525 入围与价格有效期 3 年或另行采购以先到为准，U0547 要求 10 个自然日内交付，均正确。未见明确续签条件。履约保证金依据 U0130 答不提供，正确区分未勾选的 10%。[原答卷](../../tests/fixtures/f6b/qwen/上海银行/facts/answer.txt) |
| P2浦发 | 49,912 + 7,450 | 24.87 秒 | U0196 的 2026-12-01 至 2029-11-30 正确。U0327 有特定条件下免费延长服务期的要求，原标注为履约后果，只进全文前缀，未进相关原文，答卷漏提。U0205 的 30 天是合同签署期限，被误并入服务期。全文无保证金条款，履约保证金答未找到、依据为空，符合原文。[原答卷](../../tests/fixtures/f6b/qwen/P2浦发/facts/answer.txt) |

- 上海银行其余 15 项中，1 项完全相同，3 项仅依据变化，11 项值有变化。采购人和代理机构多写地址，分册要求补入电子版封装，包划分从未找到变为未划分包件，U0525、U0619 不足以证明不分包。[完整差异](../../tests/fixtures/f6b/qwen/上海银行/facts/diff.json)
- P2浦发其余 15 项中，6 项完全相同，4 项仅依据变化，5 项值有变化。递交截止保留两处日期冲突，开标时间省略地点，递交方式、分册和联系人文字变化。[完整差异](../../tests/fixtures/f6b/qwen/P2浦发/facts/diff.json)
- 两份原文未发现明确写作“续签、续约、续期”的条款。固定用例确认新口径进入题面并可接收带续签条件的回答。真实样本不能证明模型能完整提取所有延长期限，尤其要看 U0327。

## 定向验证

原文件增加或调整用例，依赖和关口选用 test_shell.py。两种本地夹具入口仅在新建临时副本设置 focus 步骤。原宿主解读 RPC 用例中 P2 的旧空值断言同步改成 U0123，按本次运行范围未跑宿主测试。

```sh
export PYTHONDONTWRITEBYTECODE=1 TMPDIR="$PWD/tests/fixtures/f6b/tmp" PYTHONPATH="$PWD:$PWD/tests"
export BIDFLOW_WIKI="$PWD/tests/fixtures/wiki" BIDFLOW_PROJECTS="$PWD/tests/.dsh-web/workspace/projects"
export BIDFLOW_LIBRARY="$PWD/tests/fixtures/library" BIDFLOW_EVAL="$PWD/tests/fixtures/eval" BIDFLOW_PENDING="$PWD/tests/fixtures/f6b/tmp/pending"
.venv/bin/python -m unittest discover -s tests -p test_interpret.py -v
.venv/bin/python -m unittest discover -s tests -p test_shell.py -v
.venv/bin/python -m unittest discover -s tests -p test_wiki_growth.py -v
npm --prefix plugin/preview run build
node --test --test-name-pattern='插件主页面渲染两套项目夹具副本.*解读|知识库、一同成长和归档页使用夹具副本' plugin/bidflow/test/client.test.mjs
```

| 输出 | 结果 |
| --- | --- |
| [解读](../../tests/fixtures/f6b/interpret.log) | Ran 15 tests in 3.015s，OK。含列顺序、跨项引用、重复、漏项、状态、空结论、拆题、无命中、重做与失败 |
| [关口和重跑](../../tests/fixtures/f6b/shell.log) | Ran 10 tests in 0.887s，OK。含手动及自动放行、单独回退和重问耗尽 |
| [知识库](../../tests/fixtures/f6b/wiki_growth.log) | Ran 10 tests in 1.651s，OK |
| [客户端构建](../../tests/fixtures/f6b/build.log) | 已生成插件客户端（13,893,074 字节） |
| [两条客户端用例](../../tests/fixtures/f6b/client.log) | tests 2，pass 2，fail 0。含三态卡片、等待与失败、依据、重做选项、P2 结构化与空表、知识页选中 |

## 专用 Web 和证据

核对启动命令、父子进程、工作目录、DSH_HOME、数据路径和监听端口后，停止 PID 70874，从根目录执行 `./tests/dsh-web.command`，默认 127.0.0.1:3080，最终 PID 17444。[进程记录](../../tests/fixtures/f6b/instance.log)

- 实测副本 `F6b·上海银行·607233` 暂停在 ①，台账 497 条。网页逐张比对名称、状态和完整结论，与本地 Qwen 产物一致。[进度](../../tests/fixtures/f6b/web/01-进度页.png) · [总览](../../tests/fixtures/f6b/web/02-重点提示和基本概况.png)
- [重做对话框](../../tests/fixtures/f6b/web/03-重做重点提示.png)共有 10 个选项，选择重点提示后取消。未提交意见，未通过网页调用模型。
- 付款条件位置 1 打开 U0131，右侧第 23 页高亮。成果归属位置 2 打开 U0180，右侧第 29 页高亮。[付款](../../tests/fixtures/f6b/web/04-付款依据.png) · [成果归属](../../tests/fixtures/f6b/web/05-成果归属依据.png)
- [知识页发布状态](../../tests/fixtures/f6b/web/06-知识页发布状态.png)显示“解读 / 重点提示 尚未发布”。发布后的选中定位由测试 wiki 的客户端用例覆盖。[网页日志](../../tests/fixtures/f6b/web-focus.log)
- [最终校验](../../tests/fixtures/f6b/check.log)核对三份副本的题面与实测记录完全相同，引用均属于本项候选。上海银行和 P2 台账、标注与原夹具逐字节相同。未运行总套件或全流程，未改实例模型配置，未处理权限弹窗，测试和证据保留在本地。

## 审核修正

两处回归均来自测试。只改了两个原测试文件，行号按修正后标注。产品代码和 W2 原始夹具均未改动。

1. **完整解读**。[bid/runner.py 第 58–59 行](../../bid/runner.py#L58)将 `focus` 纳入 `until='views'`，符合关口 ① 等待两步完成的要求。`map` 和 `focus` 都只发一条消息，旧假模型对两者都查找“招标文件的标题清单”。重点提示题没有该节，`_section` 对空匹配调用 `.group(1)`，异常从 `future.result()` 传出。[tests/test_engine.py 第 67–69 行](../../tests/test_engine.py#L67)按项提取首个候选编号并生成四列答卷。第 436、443–454 行检查 `focus` 无放弃、请求恰好一次且只有题面，另对原调用序列保留预热位置、次数和全文前缀检查。第 489 行用包含 `focus` 的七步集合做精确相等断言。
2. **W2 目录重问**。临时状态只标记了 `views` 完成，`focus` 仍在等待。[bid/engine.py 第 238–240 行](../../bid/engine.py#L238)在自动放行时也会阻止目录提前启动，因此领不到任务。[tests/test_outline.py 第 41 行](../../tests/test_outline.py#L41)仅在临时副本补设 `focus` 为 `done`。首稿报错、重问通过和落盘章类型断言均保留。

本次仅运行以下四组，51 项全部通过。临时副本位于 `tests/.dsh-web/workspace/`，模型接口由测试替身接管。

<details>
<summary>test_engine.py · Ran 14 tests in 3.086s · OK</summary>

```text
$ .venv/bin/python -m unittest discover -s tests -p test_engine.py -v
test_cli_json_is_one_line (test_engine.EngineTest.test_cli_json_is_one_line) ... ok
test_cli_release_uses_overridden_projects_root (test_engine.EngineTest.test_cli_release_uses_overridden_projects_root) ... ok
test_concurrent_submit_and_idempotence (test_engine.EngineTest.test_concurrent_submit_and_idempotence) ... ok
test_dependencies_and_retries (test_engine.EngineTest.test_dependencies_and_retries) ... ok
test_facts_retry_keeps_previous_results (test_engine.EngineTest.test_facts_retry_keeps_previous_results) ... ok
test_fake_runner_full_interpretation (test_engine.EngineTest.test_fake_runner_full_interpretation) ... ok
test_label_attempt_limit (test_engine.EngineTest.test_label_attempt_limit) ... ok
test_next_legacy_files_and_output (test_engine.EngineTest.test_next_legacy_files_and_output) ... ok
test_prefix (test_engine.EngineTest.test_prefix) ... ok
test_read_state_does_not_change_existing_project (test_engine.EngineTest.test_read_state_does_not_change_existing_project) ... ok
test_release_restores_pending_without_counting_an_attempt (test_engine.EngineTest.test_release_restores_pending_without_counting_an_attempt) ... ok
test_requeue_completed_step_and_preserve_retry_history (test_engine.EngineTest.test_requeue_completed_step_and_preserve_retry_history) ... ok
test_stale_reclaims_without_incrementing_attempt (test_engine.EngineTest.test_stale_reclaims_without_incrementing_attempt) ... ok
test_task_and_partial_queries_are_read_only (test_engine.EngineTest.test_task_and_partial_queries_are_read_only) ... ok

----------------------------------------------------------------------
Ran 14 tests in 3.086s

OK
```

</details>

<details>
<summary>test_outline.py · Ran 12 tests in 1.461s · OK</summary>

```text
$ .venv/bin/python -m unittest discover -s tests -p test_outline.py -v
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
Ran 12 tests in 1.461s

OK
```

</details>

<details>
<summary>test_shell.py · Ran 10 tests in 0.595s · OK</summary>

```text
$ .venv/bin/python -m unittest discover -s tests -p test_shell.py -v
test_automatic_gate_also_waits_and_no_hit_needs_no_lease (test_shell.ShellTest.test_automatic_gate_also_waits_and_no_hit_needs_no_lease) ... ok
test_draft_preserves_placeholders_and_final_file (test_shell.ShellTest.test_draft_preserves_placeholders_and_final_file) ... ok
test_first_gate_waits_for_views_and_focus (test_shell.ShellTest.test_first_gate_waits_for_views_and_focus) ... ok
test_focus_rerun_keeps_later_gate_and_outputs (test_shell.ShellTest.test_focus_rerun_keeps_later_gate_and_outputs) ... ok
test_gate_numbers_and_required_gates (test_shell.ShellTest.test_gate_numbers_and_required_gates) ... ok
test_gates_can_stop_skip_and_confirm_but_four_and_six_are_required (test_shell.ShellTest.test_gates_can_stop_skip_and_confirm_but_four_and_six_are_required) ... ok
test_meta_defaults_and_archive (test_shell.ShellTest.test_meta_defaults_and_archive) ... ok
test_pause_stops_lease_and_continue_advances_again (test_shell.ShellTest.test_pause_stops_lease_and_continue_advances_again) ... ok
test_rerun_archives_results_and_recovers_upstream_input (test_shell.ShellTest.test_rerun_archives_results_and_recovers_upstream_input) ... ok
test_review_branch_and_final_confirmation (test_shell.ShellTest.test_review_branch_and_final_confirmation) ... ok

----------------------------------------------------------------------
Ran 10 tests in 0.595s

OK
```

</details>

<details>
<summary>test_interpret.py · Ran 15 tests in 2.246s · OK</summary>

```text
$ .venv/bin/python -m unittest discover -s tests -p test_interpret.py -v
test_basic_facts_keep_evidence_and_distinguish_deposits (test_interpret.InterpretTests.test_basic_facts_keep_evidence_and_distinguish_deposits) ... ok
test_checks_and_fact_edit_keep_evidence_and_count_training_samples (test_interpret.InterpretTests.test_checks_and_fact_edit_keep_evidence_and_count_training_samples) ... ok
test_distinct_tables_and_conflicting_total (test_interpret.InterpretTests.test_distinct_tables_and_conflicting_total) ... ok
test_facts_redo_only_regenerates_selected_output (test_interpret.InterpretTests.test_facts_redo_only_regenerates_selected_output) ... ok
test_focus_candidates_and_direct_absence (test_interpret.InterpretTests.test_focus_candidates_and_direct_absence) ... ok
test_focus_redo_only_and_retry (test_interpret.InterpretTests.test_focus_redo_only_and_retry) ... ok
test_focus_validation_and_split (test_interpret.InterpretTests.test_focus_validation_and_split) ... ok
test_label_correction_updates_the_chapter_without_rebuilding_ledger (test_interpret.InterpretTests.test_label_correction_updates_the_chapter_without_rebuilding_ledger) ... ok
test_new_fact_rules_and_deposit_order (test_interpret.InterpretTests.test_new_fact_rules_and_deposit_order) ... ok
test_score_by_named_columns_and_alignment (test_interpret.InterpretTests.test_score_by_named_columns_and_alignment) ... ok
test_score_groups_prices_and_chapters (test_interpret.InterpretTests.test_score_groups_prices_and_chapters) ... ok
test_search_all_labels_width_context_limit_and_no_writes (test_interpret.InterpretTests.test_search_all_labels_width_context_limit_and_no_writes) ... ok
test_source_assignment_uses_real_confirmed_outline_and_locates_full_word (test_interpret.InterpretTests.test_source_assignment_uses_real_confirmed_outline_and_locates_full_word) ... ok
test_two_real_projects_show_evidence_and_current_gate (test_interpret.InterpretTests.test_two_real_projects_show_evidence_and_current_gate) ... ok
test_typed_redo_only_replaces_selected_type_and_preserves_manual_rows (test_interpret.InterpretTests.test_typed_redo_only_replaces_selected_type_and_preserves_manual_rows) ... ok

----------------------------------------------------------------------
Ran 15 tests in 2.246s

OK
```

</details>

3. **分包题面的重点提示**。原先两份短原文都没有命中检索词，程序直接判为未提及，`focus` 返回空任务列表，触发 `check_task_files` 第 304 行的非空断言。[tests/test_files_lots.py 第 93 行](../../tests/test_files_lots.py#L93)的多包共用合同段和[第 322 行](../../tests/test_files_lots.py#L322)的单包正文均补入“验收合格后付款。”，使两份原文都能命中“付款条件”。第 298–315 行的步骤遍历和全部断言保持原样。

   仅改夹具后首次运行 `test_files_lots.py`，单包通过，多包的 `focus` 通过了第 310–312 行的包信息检查，在第 313 行因缺少“文件/本包适用范围”失败。原先只调用 `task_context` 拼接了包号和名称等信息，未加载多包知识页，该页也未绑定 `focus`。

   [bid/focus.py 第 82 行](../../bid/focus.py#L82)改用 `wiki.rules(None, 'focus', pr, conditional_only=True)`，由现有机制拼接本包信息和多包知识页。重点提示表仍只列本题命中项，包信息和知识页一并计入题长。[测试 wiki 的“文件/本包适用范围”第 3 行](../../tests/fixtures/wiki/文件/本包适用范围.md#L3)在 `steps` 中加入 `focus`，保留 `when: 多包` 和原正文。真实 wiki 未改，发布时需同步该页的步骤绑定。

   复测确认多包子项目的 `focus` 题面以 `# 本包信息` 开头且只出现一次，包含包 2（橙）、其他包 1（蓝）和适用范围知识页。带包号的单包项目不含上述包信息或适用范围知识页。以下为本轮修正后四组完整输出，共 63 项通过，未调用模型。

<details>
<summary>test_files_lots.py · Ran 24 tests in 1.706s · OK</summary>

```text
$ .venv/bin/python -m unittest discover -s tests -p test_files_lots.py -v
test_title_uses_nearest_paragraphs (test_files_lots.EmbedTitleTest.test_title_uses_nearest_paragraphs) ... ok
test_all_model_tasks_for_child (test_files_lots.LotsTest.test_all_model_tasks_for_child) ... ok
test_card_title_fields_and_legacy_prompt (test_files_lots.LotsTest.test_card_title_fields_and_legacy_prompt) ... ok
test_change_scope_and_cover (test_files_lots.LotsTest.test_change_scope_and_cover) ... ok
test_code_and_conflict (test_files_lots.LotsTest.test_code_and_conflict) ... ok
test_creation_deadline_and_kind (test_files_lots.LotsTest.test_creation_deadline_and_kind) ... ok
test_creation_disagreement_requires_explicit_owners (test_files_lots.LotsTest.test_creation_disagreement_requires_explicit_owners) ... ok
test_creation_question_scope_and_evidence (test_files_lots.LotsTest.test_creation_question_scope_and_evidence) ... ok
test_creation_settings_and_lot_overrides (test_files_lots.LotsTest.test_creation_settings_and_lot_overrides) ... ok
test_creation_table_only_and_manual_no_lots (test_files_lots.LotsTest.test_creation_table_only_and_manual_no_lots) ... ok
test_creation_uncertain_and_failed (test_files_lots.LotsTest.test_creation_uncertain_and_failed) ... ok
test_different_chapter_numbers (test_files_lots.LotsTest.test_different_chapter_numbers) ... ok
test_edit_review_and_fallback (test_files_lots.LotsTest.test_edit_review_and_fallback) ... ok
test_embedded_and_corrupt (test_files_lots.LotsTest.test_embedded_and_corrupt) ... ok
test_header_rules_and_fallback (test_files_lots.LotsTest.test_header_rules_and_fallback) ... ok
test_inheritance_and_ledger (test_files_lots.LotsTest.test_inheritance_and_ledger) ... ok
test_legacy (test_files_lots.LotsTest.test_legacy) ... ok
test_number_only_and_conflicting_evidence (test_files_lots.LotsTest.test_number_only_and_conflicting_evidence) ... ok
test_order_and_attachment (test_files_lots.LotsTest.test_order_and_attachment) ... ok
test_shared_evidence_across_files (test_files_lots.LotsTest.test_shared_evidence_across_files) ... ok
test_sheet (test_files_lots.LotsTest.test_sheet) ... ok
test_single_lot_with_number_has_no_context (test_files_lots.LotsTest.test_single_lot_with_number_has_no_context) ... ok
test_split_duplicate_cover_and_prices (test_files_lots.LotsTest.test_split_duplicate_cover_and_prices) ... ok
test_unknown_and_override (test_files_lots.LotsTest.test_unknown_and_override) ... ok

----------------------------------------------------------------------
Ran 24 tests in 1.706s

OK
```

</details>

<details>
<summary>test_interpret.py · Ran 15 tests in 2.318s · OK</summary>

```text
$ .venv/bin/python -m unittest discover -s tests -p test_interpret.py -v
test_basic_facts_keep_evidence_and_distinguish_deposits (test_interpret.InterpretTests.test_basic_facts_keep_evidence_and_distinguish_deposits) ... ok
test_checks_and_fact_edit_keep_evidence_and_count_training_samples (test_interpret.InterpretTests.test_checks_and_fact_edit_keep_evidence_and_count_training_samples) ... ok
test_distinct_tables_and_conflicting_total (test_interpret.InterpretTests.test_distinct_tables_and_conflicting_total) ... ok
test_facts_redo_only_regenerates_selected_output (test_interpret.InterpretTests.test_facts_redo_only_regenerates_selected_output) ... ok
test_focus_candidates_and_direct_absence (test_interpret.InterpretTests.test_focus_candidates_and_direct_absence) ... ok
test_focus_redo_only_and_retry (test_interpret.InterpretTests.test_focus_redo_only_and_retry) ... ok
test_focus_validation_and_split (test_interpret.InterpretTests.test_focus_validation_and_split) ... ok
test_label_correction_updates_the_chapter_without_rebuilding_ledger (test_interpret.InterpretTests.test_label_correction_updates_the_chapter_without_rebuilding_ledger) ... ok
test_new_fact_rules_and_deposit_order (test_interpret.InterpretTests.test_new_fact_rules_and_deposit_order) ... ok
test_score_by_named_columns_and_alignment (test_interpret.InterpretTests.test_score_by_named_columns_and_alignment) ... ok
test_score_groups_prices_and_chapters (test_interpret.InterpretTests.test_score_groups_prices_and_chapters) ... ok
test_search_all_labels_width_context_limit_and_no_writes (test_interpret.InterpretTests.test_search_all_labels_width_context_limit_and_no_writes) ... ok
test_source_assignment_uses_real_confirmed_outline_and_locates_full_word (test_interpret.InterpretTests.test_source_assignment_uses_real_confirmed_outline_and_locates_full_word) ... ok
test_two_real_projects_show_evidence_and_current_gate (test_interpret.InterpretTests.test_two_real_projects_show_evidence_and_current_gate) ... ok
test_typed_redo_only_replaces_selected_type_and_preserves_manual_rows (test_interpret.InterpretTests.test_typed_redo_only_replaces_selected_type_and_preserves_manual_rows) ... ok

----------------------------------------------------------------------
Ran 15 tests in 2.318s

OK
```

</details>

<details>
<summary>test_shell.py · Ran 10 tests in 0.573s · OK</summary>

```text
$ .venv/bin/python -m unittest discover -s tests -p test_shell.py -v
test_automatic_gate_also_waits_and_no_hit_needs_no_lease (test_shell.ShellTest.test_automatic_gate_also_waits_and_no_hit_needs_no_lease) ... ok
test_draft_preserves_placeholders_and_final_file (test_shell.ShellTest.test_draft_preserves_placeholders_and_final_file) ... ok
test_first_gate_waits_for_views_and_focus (test_shell.ShellTest.test_first_gate_waits_for_views_and_focus) ... ok
test_focus_rerun_keeps_later_gate_and_outputs (test_shell.ShellTest.test_focus_rerun_keeps_later_gate_and_outputs) ... ok
test_gate_numbers_and_required_gates (test_shell.ShellTest.test_gate_numbers_and_required_gates) ... ok
test_gates_can_stop_skip_and_confirm_but_four_and_six_are_required (test_shell.ShellTest.test_gates_can_stop_skip_and_confirm_but_four_and_six_are_required) ... ok
test_meta_defaults_and_archive (test_shell.ShellTest.test_meta_defaults_and_archive) ... ok
test_pause_stops_lease_and_continue_advances_again (test_shell.ShellTest.test_pause_stops_lease_and_continue_advances_again) ... ok
test_rerun_archives_results_and_recovers_upstream_input (test_shell.ShellTest.test_rerun_archives_results_and_recovers_upstream_input) ... ok
test_review_branch_and_final_confirmation (test_shell.ShellTest.test_review_branch_and_final_confirmation) ... ok

----------------------------------------------------------------------
Ran 10 tests in 0.573s

OK
```

</details>

<details>
<summary>test_engine.py · Ran 14 tests in 3.100s · OK</summary>

```text
$ .venv/bin/python -m unittest discover -s tests -p test_engine.py -v
test_cli_json_is_one_line (test_engine.EngineTest.test_cli_json_is_one_line) ... ok
test_cli_release_uses_overridden_projects_root (test_engine.EngineTest.test_cli_release_uses_overridden_projects_root) ... ok
test_concurrent_submit_and_idempotence (test_engine.EngineTest.test_concurrent_submit_and_idempotence) ... ok
test_dependencies_and_retries (test_engine.EngineTest.test_dependencies_and_retries) ... ok
test_facts_retry_keeps_previous_results (test_engine.EngineTest.test_facts_retry_keeps_previous_results) ... ok
test_fake_runner_full_interpretation (test_engine.EngineTest.test_fake_runner_full_interpretation) ... ok
test_label_attempt_limit (test_engine.EngineTest.test_label_attempt_limit) ... ok
test_next_legacy_files_and_output (test_engine.EngineTest.test_next_legacy_files_and_output) ... ok
test_prefix (test_engine.EngineTest.test_prefix) ... ok
test_read_state_does_not_change_existing_project (test_engine.EngineTest.test_read_state_does_not_change_existing_project) ... ok
test_release_restores_pending_without_counting_an_attempt (test_engine.EngineTest.test_release_restores_pending_without_counting_an_attempt) ... ok
test_requeue_completed_step_and_preserve_retry_history (test_engine.EngineTest.test_requeue_completed_step_and_preserve_retry_history) ... ok
test_stale_reclaims_without_incrementing_attempt (test_engine.EngineTest.test_stale_reclaims_without_incrementing_attempt) ... ok
test_task_and_partial_queries_are_read_only (test_engine.EngineTest.test_task_and_partial_queries_are_read_only) ... ok

----------------------------------------------------------------------
Ran 14 tests in 3.100s

OK
```

</details>
