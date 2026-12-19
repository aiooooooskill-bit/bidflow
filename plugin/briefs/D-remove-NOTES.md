# D-remove 第一段 · 删除与回归

**第一段完成，待审核。** 17 组回归通过，① 耗时 472.9 → 381.9 秒。嘉兴资格召回下降，未采纳标注候选。真实库尚待 Claude 同步发布。

依据 [Claude 审核](D-measure-NOTES.md#claude-审核2026-12-18)。两份金标共 177 个废标或资格单元，台账完全未引用 0 个，异型引用 5 个。九个项目 17 组结果仅一处引用缺口，内容已有其他条目承接。717 条待复核中 654 条无价值，重跑也不能稳定识别类型错误。按用户决定删除整条链路，保留按类型的标注评测。

## 删除前的依赖清单

2026-12-18，先登记再动代码。下列为**改前行号**，参见[扫描记录](../../tests/fixtures/d-remove/dependencies.log)。另核查了无关键字的编号、文件枚举、步骤次序、题号、静态计数和测试数据。

|位置|依赖及处理|
|---|---|
|.dsh/skills/bid-discover/SKILL.md 1–15，bid/steps.py 260–280|整份技能及逐章出题、核验、重试，删除。保留共用条目解析及 ledger_retry。|
|bid/flow.py 3–4、14、43，bid/engine.py 20、243–249、393–394、469–477、530–546、845–859|删注册、从 map 分叉和汇入 views 的依赖、共享前缀成员、合并分支、两次上限、按章长度估算、单份重做和 partial 计数。① 只等概况和台账。|
|bid/rerun.py 13–14，bid/cli.py 37|删步骤输出与命令，重跑产物限于九份解读。步骤选择和子命令表也由注册表生成。|
|bid/views.py 1–6、21–60、93、122–142|删对齐、去重、分歧和未覆盖分组、复核排除、报告写入和汇总。|
|bid/interpret.py 13–15、114–115、126–138、194–195、243–308、327–329、407–409、442–443、502–523、530|删原文与解读中的缺口和类型选项、修正标注联动、补录、驳回、改判、复核记录、待审目标、重做及撤销时对报告的联动。保留 75–101、220–242、309–338、369–403 的手工登记、鉴权、影响范围和归章。|
|bid/wiki.py 12，bid/wiki_review.py 19，bid/growth.py 118–123、173–178|删合法步骤、页面映射、cNN-d 题号和样本提示重排规则。步骤标题、样本列表和评测修订号随注册表及有效知识页变化。|
|plugin/bidflow/index.js 257，host/tools.js 18–22，host/files.js 15、269–279、317–328|删处理 RPC 和关口摘要 gaps。文件列表、预览及路径解析共用 Markdown 筛选，需限定生效产物，避免枚举或打开旧报告。|
|plugin/preview/src/client-main.js 127–156、197、590–595、1102、1219–1222、1279–1367、1465–1666|删步骤、产出计数中的 10、反向链接、报告导航、编辑器、两类决策、右栏、重做选项和样式。手工条目独立于九份解读。|
|plugin/preview/src/knowledge-locale.js 8，WikiPage.js 7，plugin/bidflow/client.js|删步骤译名及页序，使用既有 build.mjs 重建客户端。|
|wiki/解读/废标与资格识别.md 1–16、文件/本包适用范围.md 3、README.md 9|核对 label 口径后删专页和步骤引用。只动 tests/fixtures/wiki，另交发布稿。真实库 log.md 及 Obsidian 工作区是历史记录。|
|plugin/docs/OSS-RESEARCH.md 14、25、27、49、73–95，plugin/PLAN.md 26|纠正保留建议与现行流水线，区分历史测量和现状。plugin/design、preview/ref、既往任务记录和本地历史测量数据不参与运行或打包。|
|tests/test_engine.py 89–555，tests/test_interpret.py 56–181，plugin/bidflow/test/host.test.mjs 61–76、256–258、848–897，client.test.mjs 486–487、776–806、968|同步租题、重试、并发、部分结果、模拟答卷、重做、关口、样本量及 UI 断言。核对冻结测试夹具中的步骤、事件、任务与视图。|
|tests/fixtures/l3-w-fix/test_wfix.py 291 起、discovery/discovery.test.mjs、l3-1-fix3/suites.sh|原文件移除 D1、D2 专项及其前置条件。保留 X2 逐题比对、D3 权限、取消、确认、归章、重跑四种范围及原入口。unittest discover 是 Python 用例发现。|

补查的间接依赖有 tests/test_wiki_growth.py 第 25 行及客户端知识页分类数、第五关步骤序号。L3-W-fix 的 discovery/qwen_discover.py 和 discovery/audit.py 专门实测 D1、D2，直接调用已移除接口，随用例删除。既有答卷和报告保留。

无关同名项包括 bid/compose.py 的 gaps 和 bid/assemble.py 的调用，负责检查成稿缺口。④ 选材缺口也独立。项目不做迁移，不读取旧报告或给废弃步骤加开关。

## 实际删除和保留项

清单中的生产分支、命令、样式及译名均已删除。整文件删除为 .dsh/skills/bid-discover/SKILL.md 第 1–15 行（含目录）、tests/fixtures/wiki/解读/废标与资格识别.md 第 1–16 行，以及本地 tests/fixtures/l3-w-fix/discovery 下 qwen_discover.py 第 1–61 行和 audit.py 第 1–74 行。保留历史测量资料、旧项目及其他步骤的 11–15 号文件。客户端由 [build.mjs](../preview/build.mjs) 重建，[构建记录](../../tests/fixtures/d-remove/build.log)在本地。

- [流程](../../bid/flow.py#L7)共 19 步。① 为 parse → map → label → facts、ledger → views。按章提前入账的逻辑仍在 [engine.py](../../bid/engine.py#L294)。[逐段标注](../../bid/steps.py#L89)读原文、章节角色和标注知识页。[台账整理](../../bid/steps.py#L182)读标注、角色、原文、共用条目，按本批引用做覆盖核对。[补问](../../bid/steps.py#L248)只带遗漏单元，[原入口测试](../../tests/test_engine.py#L125)故意漏掉 U0002 后核对补问范围。
- [解读视图](../../bid/views.py#L6)只输出 01–09。02 资格和 06 废标都由台账按类型筛选，09 仍补充标注为待澄清但未入账的单元。定向重做仍可逐批重查原文。[重跑范围](../../bid/rerun.py#L12)直接取视图清单。[文件接口](../bidflow/host/files.js#L15)按当前产出编号筛选，列表、预览、路径解析共用校验。
- [⑥ 废标审查](../../bid/build.py#L740)从台账筛选废标和人工指定交审编号，再对照目录。原有四包 [逐题断言](../../tests/fixtures/l3-w-fix/test_wfix.py#L304)保留，冒烟 W 28 道、浦发 17 道、嘉兴 23 道、上海银行 21 道共 89 道初审题逐字一致。
- **D3 在①确认解读的关口摘要下方、九份解读导航上方**，只在有可撤销条目时显示「手工新增的台账条目」。[入口和确认](../preview/src/client-main.js#L1510)复用原文定位和按钮，展示编号、类型、摘要和回退影响。选择这个位置是因为②确认后在原文手工指定章节或交审会创建「其他」条目，按单个类型放置容易找不到。它独立于重做和已核对计数。
- [登记校验和范围计算](../../bid/interpret.py#L74)、[撤销](../../bid/interpret.py#L244)、[原文手工归章](../../bid/interpret.py#L301)及 [清理归章](../../bid/outline.py#L125)沿用原判断。台账与手工登记都须有手工标记、同编号及同一引用集合。在锁内重算起始步骤，变化时拒绝，保留活动任务保护。未被使用时无需重跑，已被使用时按[四类实测](../../tests/fixtures/d-remove/reset.json)从目录骨架、条目归章、正文分节或逐条审查归档回退。不会自动调用模型。
- [打包客户端测试](../../tests/fixtures/l3-w-fix/discovery/discovery.test.mjs#L65)原位保留，目录名是既有测试入口。副本拒绝伪造 R341，取消后仍为 588 条，确认撤销 R588 后为 587 条，资格 110 → 109，无需重跑。[撤销前](../../tests/fixtures/d-remove/before-undo.html) · [撤销后](../../tests/fixtures/d-remove/after-undo.html) · [RPC](../../tests/fixtures/d-remove/undo-rpc.json) · [手工归章与撤销](../../tests/fixtures/d-remove/actions-rpc.json)。另测忙碌、运行、重做时禁用及登记引用不符的拒绝。
- 只就地更新本地 tests/fixtures/projects 和 l3-w-fix/projects 用例所需的冻结状态与产物，清掉对应任务、结果和报告。知识页 33 → 32，上海银行训练样本 135 → 120，⑤占位核对序号 15 → 14。同步修改 tests/test_wiki_growth.py、tests/fixtures/README.md 和插件原测试。没有给项目写转换代码。

## 关键词核验和发布边界

按任务书执行 `grep -rn --exclude-dir=__pycache__ 'discover\|二次发现' bid/ plugin/preview/src plugin/bidflow/index.js wiki/ .dsh/`。[原始输出](../../tests/fixtures/d-remove/grep.log)共四行，全部在受保护的真实库。另扫 host、客户端包和测试知识库，未见相关业务引用。

|命中|原因和发布处理|
|---|---|
|wiki/文件/本包适用范围.md:3|真实页首仍列旧步骤，发布稿已删掉这一个步骤。|
|wiki/README.md:9|真实步骤说明仍有旧条目，发布稿已去掉。|
|wiki/解读/废标与资格识别.md:3|真实专页只供旧步骤使用，发布时整页删除。|
|wiki/解读/废标与资格识别.md:16|同页变更记录中的技能名，随整页删除。|

**发布前置条件**是 Claude 同步替换本包适用范围页、README 并删除专页。程序严格校验题面知识页的步骤名，未发布的真实库会报「steps 为空或写错」。验证始终指定夹具库，基线评测单独使用原始知识页。未绕过校验。

## 标注口径与评测方法

label 读取条款类型、条款标注要点、合同模板条款，多包另读本包适用范围。原规则已有资格证明材料、否定清单、商务技术要求及签约后果，缺少对投标人准入与产品、服务、交付物的明确区分。[候选正文](../../tests/fixtures/d-remove/candidate.txt)只给「条款标注要点」加一条通用边界。每子项输出一条并同时引用引导句是旧任务的输出要求，逐段标注已有承接规则，不迁入。

[实测入口](../../tests/fixtures/d-remove/measure.py)直接运行原 eval/label_eval.py 的 main。使用项目解析结果、角色和金标的本地副本，BIDFLOW_EVAL 指向 tests/fixtures/d-remove/scores。模型为 127.0.0.1:8000 的 ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF:IQ3_XXS，评测温度 0、并发 4。先原口径后候选，每个配置每份文件独立两次。上海银行是调优集，嘉兴是验证集，不按验证集调词。

按原脚本分别报告召回率、精确率。两次不相同的数值只列范围。另按原文编号核对两轮都命中、都漏和不稳定的单元，避免不同样本的涨跌相互抵销。[比对脚本](../../tests/fixtures/d-remove/compare.py)核对分母和漏答。任一类型两轮召回均下降、两轮共同命中数量减少或原来两轮都命中的单元变成两轮都漏，均不采用候选。未完整作答也不据此放行。

### 当前基线

[四次运行日志](../../tests/fixtures/d-remove/base.log)及[逐单元预测](../../tests/fixtures/d-remove/scores/runs/)。每次上海银行 954 个、嘉兴 1,021 个单元，均无漏答。原知识库修订 d6231f4d。表中「两轮命中」是同一单元在两轮都标对的数量，不替代脚本原始召回率。

|项目|金标类型|召回率|精确率|两轮命中|两轮都漏|
|---|---|---:|---:|---:|---|
|上海银行|废标|90.7%–97.7%|81.2%–85.7%|39/43|U0480|
|上海银行|资格|96.2%|85.4%–86.4%|75/79|U0246、U0252|
|嘉兴|废标|100%|88.5%–90.2%|46/46|无|
|嘉兴|资格|100%|64.3%–69.2%|9/9|无|

上海银行资格两轮各命中 76 个，但两轮命中的并非完全相同的单元。嘉兴资格只有 9 个正例，少命中一个就会下降约 11.1 个百分点。评测只检查逐段标注，无法据此断言整理台账后类型全部正确。

### 候选与处置

[四次候选日志](../../tests/fixtures/d-remove/candidate.log) · [逐单元对照](../../tests/fixtures/d-remove/comparison.json) · [候选出题页及题数](../../tests/fixtures/d-remove/candidate-prompts.json)。候选修订 c9c003b5，四次均无漏答。

|项目|类型|候选召回率|候选精确率|原 → 候选两轮共同命中|
|---|---|---:|---:|---:|
|上海银行|废标|93.0%–97.7%|83.3%–85.7%|39 → 39 / 43|
|上海银行|资格|96.2%–100%|84.0%–86.4%|75 → 76 / 79|
|嘉兴|废标|100%|90.2%–92.0%|46 → 46 / 46|
|嘉兴|资格|88.9%|44.4%–66.7%|9 → 8 / 9|

**候选不合入。** 嘉兴 U0068 规定，供应商代表若不是法定代表人，须有法定代表人出具的授权委托书。原口径两轮均标「资格」，候选两轮均标「递交」，使资格召回稳定下降 11.1 个百分点。上海银行的结果不足以抵销这项退化。没有据嘉兴反调提示。

已将夹具中的「条款标注要点」恢复至与真实页逐字节相同。最终删除专页、修改 README 和多包页，逐段标注可用的四页正文保持原样。[核对记录](../../tests/fixtures/d-remove/final-wiki.json)含漏项和最终修订号。[发布稿及改动理由](../../tests/fixtures/d-remove/wiki-drafts/改动理由.md)只含两份替换稿和整页删除说明，未包含候选。真实 wiki 留给 Claude 发布。

## ① 冒烟副本

仅把 W2 的输入文件、已确认拼接与分包信息、模拟主体和关口设置复制到 [tests/fixtures/d-remove/projects/冒烟副本](../../tests/fixtures/d-remove/projects/冒烟副本/)，未带旧状态、答案、台账或报告。[文件散列](../../tests/fixtures/d-remove/source-hashes.log)相同。用 [Host 调度脚本](../../tests/fixtures/d-remove/smoke.mjs) 调用实际插件服务，模型适配只连本机 qwen，温度 0.25、推理 low、并发 4，运行到 views。沿用④⑤⑦停点，①自动通过，按运行范围止于解读，未启动目录或桌面。用打包客户端静态渲染全部九份解读。

|指标|冒烟·L3-W2|本次副本|
|---|---:|---:|
|parse 完成至 views 完成|472.9 秒|381.9 秒|
|模型交卷数，含补问|139|104|
|角色 / 标注 / 概况|1 / 74 / 1|1 / 74 / 1|
|台账首题 + 补问|30 + 2|28 + 0|
|二次发现|31|0|
|原文单元 / 章节|1,073 / 31|1,073 / 31|
|需入账单元 / 有引用|718 / 718|697 / 697|
|台账条目|604|537|
|废标 / 资格条目|71 / 95|59 / 101|

按同一对引擎事件的墙钟时间计算，**少 91.0 秒，缩短 19.24%**。W2 二次发现持续 252.3 秒，与标注和台账重叠。两次的台账题数、模型输出及缓存状态都可能影响耗时，不把 91 秒全归因于删步骤。W2 为以前的桌面运行，这次为 Host 直跑。[W2 事件](../../tests/fixtures/d-remove/W2-steps.json) · [本次事件](../../tests/fixtures/d-remove/projects/冒烟副本/events.jsonl) · [时间与计数](../../tests/fixtures/d-remove/timing.json) · [请求记录](../../tests/fixtures/d-remove/smoke-requests.jsonl)。105 个请求包含一次 max_tokens=1 的预热，104 份业务回答均正常结束，零补问、零放弃。

[步骤状态](../../tests/fixtures/d-remove/status.json)只完成①六步。台账 537 个编号唯一、都有摘要和有效引用。概况 16 字段，①核对数为九份。逐份比对页面计数、Markdown 和原文引用，[原文引用检查](../../tests/fixtures/d-remove/view-refs.log)覆盖了概况字段和商务技术附表。另对废标、资格按台账类型独立筛选，结果与界面数据一致。见[概况](../../tests/fixtures/d-remove/01-项目概况.html)、[废标](../../tests/fixtures/d-remove/06-废标条款.html)、[资格](../../tests/fixtures/d-remove/02-资格要求.html)、[全部计数](../../tests/fixtures/d-remove/view-counts.json)。

### 为什么少了 67 条

[逐题比对](../../tests/fixtures/d-remove/prompt-check.json)显示解析单元、角色结果及 74 道标注题完全相同。模型给出的标签集合在 138 个单元上有差异，依赖标注选段的概况和台账输入也随之变化。

- [单元覆盖](../../tests/fixtures/d-remove/coverage.json)显示仅 W2 引用 44 个，副本标为无 39 个、事实 5 个。仅副本引用 23 个。两边各自要求入账的单元都得到引用。两次都没有独立整包金标，不能推断所有义务都已正确识别。
- 台账条数等于不同引用单元数，加上重复引用次数，减去同一条内首个以外的引用数。W2 为 718 + 167 − 281 = 604，副本为 697 + 125 − 285 = 537。差额为单元数减少 21、重复引用减少 42、同条额外引用增加 4。
- [跨次类型差异](../../tests/fixtures/d-remove/types-delta.json)中，W2 的资格引用本次均仍在台账，废标引用只有 U0480 本次全无引用。该句说明表格及法定情形之外的其他不符“而不导致响应无效”，本次标无。D-measure 提到的 W2 引用缺口 U0035 本次由资格 R009 引用。
- **仍有标注到台账的类型变化。** [本次逐项核对](../../tests/fixtures/d-remove/labels-vs-ledger.json)发现，标注为废标的 49 个单元中 46 个有废标引用，U0267、U0475、U0715 仅有其他类型引用。资格为 91/92，U0474 仅列废标。W2 对应为 49/52、86/86。标注口径允许整理时纠偏，不能把所有差异算成错判。明确需要留意的是 [U0475 标为废标/资格](../../tests/fixtures/d-remove/projects/冒烟副本/answers/label/c09-b02.txt#L18)，[台账原答](../../tests/fixtures/d-remove/projects/冒烟副本/answers/ledger/c09-l1.txt#L12)三条全为资格，R248、R250 保留否决措辞却不会因废标类型进入⑥废标专项。R154 也有否决措辞而只列递交。label_eval.py 不覆盖这个后续环节。本片未改标注、台账整理或⑥的业务规则。

## 最终回归

- 恢复原标注口径并完成冒烟后运行 `bash tests/fixtures/l3-1-fix3/suites.sh d-remove-final`。[17 组退出码均为 0](../../tests/fixtures/d-remove/suites-final.log)，[共 364 次通过](../../tests/fixtures/d-remove/reg-final.log)，含 Python 主套件 154、插件 Node 57、L3-W 17、L3-W-fix 16 等。总入口沿用原路径。
- `bash tests/fixtures/l3-w-fix/direct.sh` [逐个调用 13 个原入口](../../tests/fixtures/d-remove/direct-final.log)，10 个 Python 专项 129 次，3 个 Node 专项 7 次，全部通过。[Host 原文件](../../tests/fixtures/d-remove/host-direct.log) 39/39、[客户端原文件](../../tests/fixtures/d-remove/client-direct.log) 16/16、[D3 原文件](../../tests/fixtures/d-remove/undo.log) 2/2 单跑均通过。单跑与总入口有重叠，不累加。
- 早期回归查出两处测试依赖。⑤ 占位核对序号仍写死第 15 步，已改为第 14 步。D3 归章回退用例改用手工交审后，一度把含新增编号的目录存成归章前快照。已按实际顺序先存输入，再手工指定，仍逐项核对回退后编号、历史归档和新题。未为通过测试改变撤销权限或回退算法。
- [核验记录](../../tests/fixtures/d-remove/verification.log)。[执行前](../../tests/fixtures/d-remove/before.log)与[执行后](../../tests/fixtures/d-remove/after.log)对 projects、eval、wiki、library 的路径、大小、纳秒修改时间及 inode 清单摘要完全相同。没有改真实库、既有项目、金标或评测脚本，没有安装依赖、处理权限弹窗、暂存或提交 Git。

**第一段到此停止，等待 Claude 审核。** 未启动桌面复验，未重启 DSH，未创建第二段的「冒烟·D」，未运行整包。

## 第一段审核（Claude，2026-12-18）

**结论：通过。** Claude 已发布 wiki：删除 `解读/废标与资格识别`，替换 `README`、`文件/本包适用范围`，log 记三笔；发布后复跑总入口 17 组，均通过。

- 依赖清单完整，删除后 grep 在真实库中已无残留引用。D3 撤销入口移到 ① 关口摘要下方，理由成立。
- 资格口径候选未合入，判断正确：嘉兴 U0068 的资格召回两轮都下降。评测基线已记录。
- **新发现（记入待办）**：标注到台账这一环会改类型。U0475 标为“废标/资格”，台账三条全为资格，R248、R250 带否决措辞却不会进入 ⑥ 的废标专项审查。label_eval 只测标注，测不到这一环。这正是 D-measure 指出的真实风险（类型标错），应补一项“台账类型对照金标”的评测，再决定是否改台账整理。
