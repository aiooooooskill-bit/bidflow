# L3-1-fix5 第一段核实、修复与验证

2026-12-17 · [任务书](L3-1-fix5.md) · [上一轮第三段审核](L3-1-fix4-NOTES.md#第三段审核claude2026-12-17)

**三处代码问题已修复，原有 13 组与新增 1 组共 319 项通过。停在第一段，待审核。** 固定回放已验证缺答重问、错误表格拒收和跨位置审查。模型仍有波动，尤其是通用截图 Q14 的适用性和财报 F04 的选用。尚未进行桌面复验。

冒烟·L3-1e 的④、写作、⑥分别保持 **2、23、28** 个首题。逐题编号和条目集合不变，题面分别变化 2、18、9 份。仅格式校验未通过时沿用原有重问，首答加两次重问的上限不变。[前测](../../tests/fixtures/l3-1-fix5/precheck.log) · [结果与题面核对](../../tests/fixtures/l3-1-fix5/verify-after.log) · [产品差异](../../tests/fixtures/l3-1-fix5/changes.patch)

## Q1　④ 证明组漏答

**原委。** [L3-1 原任务书第 21 行](L3-1-placement.md#L21)限制每包新增调用不超过两次。[原记录第 20–26 行](L3-1-NOTES.md#L20)把证明节并入现有选用批次，并明确把漏答交给④人工核对。[旧校验第 252 行](../../tests/fixtures/l3-1-fix5/base/pick.py#L252)据此排除了有用途的组。可查到的依据支持这是当时控制批次的选择。现有引擎能把同一题缺项合在一起补问，保留这个例外会掩盖缺答。

**复现。** [e 的 p01 原答第 87 行起](../../tests/fixtures/l3-1-fix5/projects/烟/answers/pick/p01.txt#L87)有组标题，判断和缺口行没有节编号。G01–G08 的 5 条 Q14、1 条 Q12、1 条 Q15 判断都没有入库。旧逻辑还把没有评估的组填成“推荐候选均不适用”。

| 固定答卷回放 | 首答后补问 | 继续交 e 的旧 p01-r2 后 | 重问数 |
| --- | --- | --- | ---: |
| 修复前 | 9 个正文节 | 无缺项，8 组从未被补问 | 1 |
| 修复后 | 原 9 节和 V1C06G01–G08，共 17 项，合在 p01-r2 | 旧补答只含 9 节，因此 p01-r3 只问 8 组 | 2 |

为验证耗尽分支，第三次故意又交了原来的无编号答卷。8 组均为“未作答”，④、⑥、⑦各渲染 8 条，未出现“均不适用”或“无适用资料”。另测只漏证明组，第二次交合格答卷后立即结束，首答已收的节不覆盖。有效“不适用”、具体缺口、整组免交和未作答分别保存。[旧版回放](../../tests/fixtures/l3-1-fix5/verify-before.log) · [补问题](../../tests/fixtures/l3-1-fix5/retry-pick.md) · [引擎回执](../../tests/fixtures/l3-1-fix5/retry-pick.json) · [④](../../tests/fixtures/l3-1-fix5/pick.html) · [⑥](../../tests/fixtures/l3-1-fix5/six.html) · [⑦](../../tests/fixtures/l3-1-fix5/seven.html)

**实答。** 每轮完整跑 p01、p02，合计 24 个单元，其中 9 个证明组。修复前两轮题面与 e 首题逐字相同。以下“逐件判断”不含单独的缺口行。四轮 9 组都保存了具体缺口，G08 均选 Q12、拒 Q15，并说明另缺两项。有效缺口可以单独成答。

| 本机 Qwen | 首题数 | 重问数 | 证明组逐件判断 | G03–G05 的 Q14 |
| --- | ---: | ---: | ---: | --- |
| [修复前一](../../tests/fixtures/l3-1-fix5/qwen/before/1/proofs.json) | 2 | 0 | 9 | 部分适用，选入 |
| [修复前二](../../tests/fixtures/l3-1-fix5/qwen/before/2/proofs.json) | 2 | 0 | 5 | 不适用 |
| [修复后一](../../tests/fixtures/l3-1-fix5/qwen/after/1/proofs.json) | 2 | 0 | 5 | 部分适用，选入 |
| [修复后二](../../tests/fixtures/l3-1-fix5/qwen/after/2/proofs.json) | 2 | 0 | 5 | 部分适用，选入 |

实答未复现小标题导致的漏答，重问能否生效由固定回放验证。**变差处**是修复后两轮都选入了未标明具体事项和时段的通用 Q14，同时仍报缺专项截图。修复前也出现过一次，四轮不足以判断原因。未按标题或证书名称替模型改选。

## Q2　写作新增表内占位

[旧 write_check](../../tests/fixtures/l3-1-fix5/base/build.py#L486)只校验正文长度和条目编号，模板、报价题没有必答条目。e 的 V1C14 首答原本可以直接进入⑤。表内原位优先，重复物理页只放一次，导致年份节指向备注格，F04 缩至 25.5 毫米。此次未改合册优先级和去重。

**核对方法。** 写作出题和校验共用同一段模板。按 Markdown 表序、去除分隔行后的行序和列号核对。原格已有固定原件标记时不得增加数量。粘贴说明由模型在答案中逐字保留，紧跟占位。原 Word 并列文本框会被解析为一个段落，答卷中横排或纵排的说明必须按序拼回完整原段，每格对应一个占位，每段只用一次。程序不读占位名称，不从邻格或业务词推断。普通段落不在这项校验内。

不合格时返回错误行、表、行列，按原流程重写整章。拒收稿不进入合册。三次都被拒时该章没有可用稿，须在流程中核对缺章。程序能查明空格、越界、错格和说明与原文不符。**非空文字的含义仍由模型判断**，若模型把普通非空文字原样引作粘贴说明，逐字对照本身不能推翻该语义判断。也不对擅自拆表、换序做模糊对齐。

### e 的回放与合册

- [V1C14 第 35–37 行](../../tests/fixtures/l3-1-fix5/projects/烟/answers/write/V1C14.txt#L35)对应 U0957–U0959，第 2 张表第 2–4 行第 5 列原格均为“·”。三格一并拒收，表外第 7、23 行未报错。[补问题](../../tests/fixtures/l3-1-fix5/retry-write.md) · [连续三次错误的回执](../../tests/fixtures/l3-1-fix5/retry-write.json)
- 另检出 [V1C18 第 11 行第 5 列](../../tests/fixtures/l3-1-fix5/projects/烟/answers/write/V1C18.txt#L11)在索引表的空备注格新增证件占位。V1C04 第 17、32 行的 4 个原有粘贴位全部通过。24 份含旧重答的写作答卷共查到 8 个表内原件格，拒收上述 4 格。V2C01 原有的正文漏标另按原规则处理。
- 只撤去财务章三格的对照稿保留 e 的 O1、O2 答案。实测 [Word](../../tests/fixtures/l3-1-fix5/finance.docx) 中 F04 一次、宽 150 毫米，在“2025 年财务审计报告”标题下，表内图片为 0。
- 交 e 原答后，本机 Qwen 对两章各重问 1 次即通过。[财务章重答](../../tests/fixtures/l3-1-fix5/qwen/终测-烟/1/V1C14-r2/answer.txt)有 3 个表外原件占位，第 5、7、26 行，均在财务表之前。[索引章重答](../../tests/fixtures/l3-1-fix5/qwen/终测-烟/1/V1C18-r2/answer.txt)没有原件占位。初测中索引章曾把误加项移到表外，已收紧重问说明，要求恢复原格、不要把误加项挪出表格。
- **补充实测有波动。** 用以上两章替换 e 副本的写作稿，其余章和④固定，⑤每轮只交一份含 25 处的原件题。第一轮三个财务位置都答“资料库没有”，也未选 Q12，[财务章无图](../../tests/fixtures/l3-1-fix5/finance.log)。第二轮 O2 明确选 F04:1，Q12 也选入，[主稿和单章](../../tests/fixtures/l3-1-fix5/finance2.log)都在年份节插入 F04 一次，宽 150 毫米，[表内零图](../../tests/fixtures/l3-1-fix5/final-finance2.json)。O1、O3 仍未匹配，不能据此宣称三年财报齐全或缺年提醒稳定。未替模型补选。[首轮原答](../../tests/fixtures/l3-1-fix5/qwen/合册/1/originals/answer.txt) · [次轮原答](../../tests/fixtures/l3-1-fix5/qwen/合册/2/originals/answer.txt) · [次轮财务章](../../tests/fixtures/l3-1-fix5/projects/重答合册2/out/docx/章节/V1C14.docx)

### 其他七份文件

[按文件统计](../../tests/fixtures/l3-1-fix5/history.log) · [每份原答的路径、摘要、表内格与错误明细](../../tests/fixtures/l3-1-fix5/history.json)。项目原答含存档及补答。专项为此前保留的独立模型答卷。返工分章稿中含人工构造的测试输入，单独统计。表中只统计本次新增规则。

| 文件 | 项目原答 | 旧专项答卷 | 返工分章稿 | 拒收位置 |
| --- | ---: | ---: | ---: | --- |
| 上海银行 | 58 | 8 | 16 | 无。两份授权书专项共 8 格、分章稿 2 格通过 |
| 浦发（含 P2） | 70 | 4 | 2 | run4 V1C06 [第 16 行第 2 列](../../tests/fixtures/l3-1-fix5/projects/原答-浦发run4/history/V1C06.txt#L16) |
| 嘉兴 | 74 | 6 | 2 | run4 V1C08 [第 17 行第 1、2 列](../../tests/fixtures/l3-1-fix5/projects/原答-嘉兴run4/history/V1C08.txt#L17) |
| 邮储包 1 | 0 | 4 | 4 | 无 |
| 邮储包 2 | 0 | 0 | 4 | 无独立旧答，分章稿无拒收 |
| 撮合包 1 | 0 | 4 | 3 | 无 |
| 撮合包 2 | 0 | 0 | 3 | 无独立旧答，分章稿无拒收 |

- 浦发 U0254 的身份证件复印件要求在签署表首行第一格，U0255 为第二行。答卷将两行改排为六行，新增第 5 行第 2 列。重问针对新增格，仍应保留证件要求。嘉兴 U0974 只有两个印模栏标题，答卷另加了一行放图。印模按原口径留人工处理。三格均非模板原有粘贴格。
- 浦发、嘉兴 run3 共 34 份及嘉兴 4 份旧专项缺对应目录记录，逐格扫描均未发现表内固定原件标记，无须推测模板。邮储、撮合 4 个项目均没有历史分章写作原答，不能把分章夹具或新答算成历史全包回放。
- **补测四包。** 用 fix2 本地返工目录和模拟主体，先对旧解析副本做了 [20 个模板首题的补测](../../tests/fixtures/l3-1-fix5/writeq.log)。撮合两包旧文本框双分支重复，正确的四格也会被拒，邮储包 1 甚至按重复原文给了八格。未加程序去重或猜测。用当前解析器逐源重读副本，按源文件位置核实每包仅两处文本框文字变化，见 [撮一](../../tests/fixtures/l3-1-fix5/current-撮一.json)、[撮二](../../tests/fixtures/l3-1-fix5/current-撮二.json)、[邮一](../../tests/fixtures/l3-1-fix5/current-邮一.json)、[邮二](../../tests/fixtures/l3-1-fix5/current-邮二.json)。按当前题面重新出四份授权书，撮一第 25、43 行，撮二 15、28 行，邮一 25、59 行，邮二 17、33 行各两个粘贴位，**16 格全部首答通过**。e 的授权书新答 4 格也通过。[新答核对](../../tests/fixtures/l3-1-fix5/verify-after.log)
- [六份较早冒烟项目的交叉回放](../../tests/fixtures/l3-1-fix5/smokes.log)另有 111 份答卷。原 L3-1 第 25、41 行把四个物理格写成八格，重问。无⑥ 的 V1C12 第 36 行索引、模拟的 V3C02 第 21 行印模也重问。无⑥ 的 V1C04 第 23、39 行受旧解析重复影响，旧副本误拒四格，用现解析重读同一源件后四格全过。b、c 的侧栏说明形式通过。旧项目未改写。

## Q3　⑥ 双向核对实件

此前原件章只列本组④选材，模板正文只把本章⑤可用原件替换为名称和页次，两边都看不到对方。现在只在原件章和有⑤原件位置的章节附上其他位置清单。④取当前目录实际归属组和通过版本、归属核验的选用，⑤取合册也使用的绑定结果中可用的已选项。列编号、名称、保存位置及库内页次。重复位置可能在合册变为“详见”，题面提示不要重复计件。未匹配、已暂停、留空和仅推荐的资料不算实件。

[固定 V1C06 题](../../tests/fixtures/l3-1-fix5/review-e.md)仍写 G08 实际附入为无，另列“⑤ V1C10:O3 · Q12 Z3-ISO27001 信息安全管理体系认证证书（模拟） 第1、2页”。[反向用例](../../tests/fixtures/l3-1-fix5/review-reverse.md)在⑤留空、仅④选用时能看到 V1C06G08 的 Q12 两页，版本失效后不再列出。定向复审可见同章其他组实件，不带入题外台账号。⑥⑦仍各有 7 条查询提醒和 1 条 G08 提醒，未用别处的选用抵消缺件。

| e 固定数据，原组空选 | R289 | R533 |
| --- | --- | --- |
| [第一轮](../../tests/fixtures/l3-1-fix5/qwen/review/1/V1C06/answer.txt) | 待投标人提供。V1C10:O3 已附信息安全，质量和信息技术服务未附，无法核实得分覆盖 | 待投标人提供。已附 ISO27001，另两证未附，评分材料不全 |
| [第二轮](../../tests/fixtures/l3-1-fix5/qwen/review/2/V1C06/answer.txt) | 待投标人提供。全书见 V1C10:O3 的 ISO27001，另两证未见 | 待投标人提供。信息安全已附，另两证缺失，无法覆盖三项 |

两轮均收齐 17/17 条，重问 0 次。四条理由都点出 V1C10:O3，未逐字写资料号 Q12。另有 R133、R440 的格式结论从首轮待提供变为次轮满足。程序不判断证书是否足够得分，也未改⑦提醒口径。

## 改动与回归

| 文件 | 行号与内容 |
| --- | --- |
| [bid/pick.py](../../bid/pick.py#L190) | 16、190、198–252、322–335。格式提示、按栏核对、证明组补问和未作答。缺口无内容、判断缺理由、免交与其他答案冲突等不再用合成缺口代替有效作答 |
| [bid/fill_tables.py](../../bid/fill_tables.py#L77) | 7、77–121。复用表格和占位解析，逐格对照与并列文本框核对 |
| [bid/build.py](../../bid/build.py#L426) | 426–432、448、458–460、496–527。题面和校验共用模板，指出错误位置，按章重问 |
| [bid/pick.py](../../bid/pick.py#L391) 与 [bid/build.py](../../bid/build.py#L550) | 前者 391–435 汇总有效选材和原件，后者 550–602 按审查范围列其他位置实件 |
| [test_fix5.py](../../tests/fixtures/l3-1-fix5/test_fix5.py#L31)、[pages.mjs](../../tests/fixtures/l3-1-fix5/pages.mjs)、[suites.sh](../../tests/fixtures/l3-1-fix3/suites.sh#L25) | 31–202 的九项专项含实际前端组件离线渲染，作为第 14 组接入总入口 |
| [test_placement.py](../../tests/fixtures/l3-1/test_placement.py#L393) 与 [test_fix3.py](../../tests/fixtures/l3-1-fix3/test_fix3.py#L164) | 原先断言空答不补问、免交缺理由或冲突时登记缺口。分别更新第 393–398、164–171 行，要求按编号补问。保留换证拒用和有效免交检查 |

- 执行 `bash tests/fixtures/l3-1-fix3/suites.sh fix5-final`。[14 组全部返回 0](../../tests/fixtures/l3-1-fix3/fix5-final.results)，[319 项与源码摘要](../../tests/fixtures/l3-1-fix5/regression.log)，[专项输出](../../tests/fixtures/l3-1-fix3/fix5-final-fix5.log)。④、⑥、⑦沿用已有字段和组件，无需重建前端。
- 仅请求本机 `127.0.0.1:8000` 的 `ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF:IQ3_XXS`。温度 0.25，low，沿用引擎输出上限。共 45 份独立答卷，包括补测和调试，均正常结束。复跑校验使用已保存的答卷和题面摘要。[请求与原答](../../tests/fixtures/l3-1-fix5/qwen/) · [核对脚本](../../tests/fixtures/l3-1-fix5/verify.py)
- 现有模板填写规则已覆盖业务口径，只修改题面格式与校验，无 wiki 改动或发布稿。[开始清单](../../tests/fixtures/l3-1-fix5/before.log)和[结束清单](../../tests/fixtures/l3-1-fix5/after.log)一致，原项目 8,058 个文件、资料库 381、真实 wiki 42、eval 21 无增删、属性或内容变化。未访问禁用目录，重跑、证据及测试均在本地 tests/，无新增依赖、权限弹窗操作、Git 暂存或提交。未处理 B1 或已移交的写作与审查一致性问题。

**第一段到此停止，等待审核。**

## 第二段（Claude 审核，2026-12-17）

Claude 复跑了全部 14 组，均通过。本片没有改 wiki，不需要发布。

- **Q1 通过**：`pick_check` 不再把证明组排除在重问之外。缺口没写内容、判断缺理由、免交与其他答案冲突，都不再用合成的缺口顶替，而是重问；三次仍不合格时显示“未作答”。重问上限不变。当初排除的原因已查明（L3-1 为控制每包调用次数），现在由引擎合并重问，不增加固定调用。
- **Q3 通过**：⑥ 的题面会列出别处已附的实件，⑦ 的提醒口径不变；两轮 R289、R533 都据实写了“V1C10:O3 已附信息安全，另两证缺”。
- **Q2 基本通过，复验前需补一处**：`original_cell_errors` 按表序、行序、列号对照模板原格，不读占位名称，符合原则。七份文件逐一回放，只拒收确属新增的格。但 `write_check` 遇到表格错误时返回 `{}`，连续三次被拒后，`write_finalize` 就没有这一章的稿子，整章正文会从标书中消失，只在进度页显示“已放弃”。这比原来图片被缩小更严重，等于静默丢掉一章。要求：被拒到上限时保留最后一稿；未通过核对的新增表内占位不进入 ⑤ 匹配，也不插图，保留原文；⑥⑦ 按位置提醒“表内新增原件占位未通过核对”。另外加一条测试，覆盖“三次都被拒”的情况。
- **模型层**（不阻塞）：④ 修复后两轮都选入了通用截图 Q14（部分适用），同时仍报缺专项截图；⑤ 财报 F04 两轮的选用不一致。

### 第二段审核后补修 Q2（2026-12-17）

**连续三次表格核对失败时，保留最后一稿和未通过的占位原文。** 第一段中“三次都被拒时该章没有可用稿”的行为已修正。重问条件、上限和固定题数不变。

- [build.py 496–514、539–555](../../bid/build.py#L496) 保留每次答卷的章稿，同时返回原有核对错误。合并后只按最终稿核对，按章保存未通过的表号、行号、列号到 `out/rejected-original-cells.json`。补答已改对的格不再拦截。[rerun.py 18](../../bid/rerun.py#L18) 将记录纳入写作重跑清理。
- [fill_tables.py 91–122、159–175、232–238、327–329](../../bid/fill_tables.py#L232) 和 [placement.py 74–76](../../bid/placement.py#L74) 在创建字段时排除被拒格的原件标记，保留原文，⑤不出匹配题、不绑定旧选用，合册不插图。同章合法位置正常取件。[delivery.py 131–134](../../bid/delivery.py#L131) 在⑥⑦按每处原文列出章、行、表格坐标和起始字位，提示“表内新增原件占位未通过核对”。[差异](../../tests/fixtures/l3-1-fix5/q2.patch)
- [专项 79–132、160–175](../../tests/fixtures/l3-1-fix5/test_fix5.py#L79) 更新原有缺章断言，新增三次交卷、每稿末段不同的端到端测试。原稿、成稿和 [Word](../../tests/fixtures/l3-1-fix5/rejected-final.docx) 均保留第三稿末段。三格原文逐字核对，表内图 0 张，⑤只有 O1、O2，旧 O5 无效，合法 F04 在表外保留 1 张、宽 150 毫米。[⑥](../../tests/fixtures/l3-1-fix5/rejected-six.json) 和 [⑦](../../tests/fixtures/l3-1-fix5/rejected-seven.json) 各 3 条，位置互异。
- `bash tests/fixtures/l3-1-fix3/suites.sh fix5-q2` 的 [14 组](../../tests/fixtures/l3-1-fix3/fix5-q2.results) 全部通过，含 [fix5 专项 10 项](../../tests/fixtures/l3-1-fix3/fix5-q2-fix5.log)，[总计 320 项及源码摘要](../../tests/fixtures/l3-1-fix5/q2-report.log)。未改 wiki 或前端。

## 第三段（桌面复验）

2026-12-17，重启 DSH 后新建 **冒烟·L3-1f**，19:44:33 生成[主草稿](../../projects/冒烟·L3-1f/out/docx/响应文件草稿.docx)、[商务册、技术册、电子合一及递交清单](../../projects/冒烟·L3-1f/out/docx/草稿/)。[⑦ 待确认](../../tests/fixtures/l3-1-fix5/desktop/30-pending.jpg)，未确认终稿。**本轮有未通过项。** ④ 判断保存、财务备注不插图、跨位置核对 Q10/Q12 通过。桌面未选中 F04，无法据此认定年份节和缺年提醒通过。C12 取对三页但次序改变，部分审查理由与实件不符。

### 运行条件

- [设置](../../tests/fixtures/l3-1-fix5/desktop/01-config.jpg)与 e 相同。源文件从 e 复制到本地测试目录，[三份 SHA-256 相同](../../tests/fixtures/l3-1-fix5/desktop/source.sha256)，[1,073 个解析单元](../../tests/fixtures/l3-1-fix5/desktop/template-boxes.json)文本无差异。投标人冒烟甲科技有限公司（模拟），[授权代表](../../tests/fixtures/l3-1-fix5/desktop/04-representative.jpg)冒烟甲代表（模拟），主体、代表版本和④⑤⑦关口均与 e 一致，投标日期留空。未手改④选材或⑤原件。
- [DSH 重启及本地连接](../../tests/fixtures/l3-1-fix5/desktop/route.log)记录进程 87872 → 57231，使用 [Qwen Low](../../tests/fixtures/l3-1-fix5/desktop/02-running.jpg)，地址 `127.0.0.1:8000`。[运行记录](../../tests/fixtures/l3-1-fix5/desktop/timing.json)共 216 次交卷。④ 2 题、写作 17 题、占位核对 9 题均无重问。⑥ 21 首题加 1 次重问。全程[重问 3 次](../../tests/fixtures/l3-1-fix5/desktop/resume-check.json)，分别为台账 c30-l3、归章 a01 和审查 fb3，无放弃、无重复交卷。八份[知识页核对](../../tests/fixtures/l3-1-fix5/desktop/wiki-check.json)均一致。
- f 生成 573 条台账、2 册 18 章，e 为 553 条、3 册 25 章。下文以 f 的号码和主稿段号为准，合同页次采用业绩库连续页号。[⑥](../../tests/fixtures/l3-1-fix5/desktop/21-six.jpg)共 336 条，满足 205、待投标人提供 104、线下办理 25、不满足 2。两条不满足为 R139 和 R372，分别在承诺书章找报价表、在报价表章找承诺书。[审查记录](../../tests/fixtures/l3-1-fix5/desktop/desktop-audit.json)

### ④ 判断与⑥双向核对

- **9 个证明组均有保存的判断，0 组未作答。** [原答](../../projects/冒烟·L3-1f/answers/pick/p01.txt#L59)的 6 条候选判断全部[落盘](../../tests/fixtures/l3-1-fix5/desktop/pick-audit.json)。G01、G02、G08、G09 写了具体缺口。G03 [选 Q12、排除已过期 Q15](../../tests/fixtures/l3-1-fix5/desktop/06-cert.jpg)，缺质量、信息技术服务两证。G04 选 Q10。G05–G07 [均选 Q14、判部分适用并列明专项缺口](../../tests/fixtures/l3-1-fix5/desktop/07-query.jpg)。[汇总项](../../tests/fixtures/l3-1-fix5/desktop/08-exempt.jpg) V1C06 的 R143、R376、R035 另存“本组无需原件”和理由，⑥⑦各 0 条提醒。
- **跨位置实件可见。** f 的认证号是 R290。[⑥原答](../../projects/冒烟·L3-1f/answers/review/V1C06.txt#L11)写明 Q12 第 1、2 页已附，仍缺另两证。与[第 17 页](../../tests/fixtures/l3-1-fix5/desktop/render-main/page-17.png)相符。本次 Q12 来自④，未自然复现 e 的“④空、⑤有 Q12”，该方向同件对照见第一段 e 的两轮回放。f 的[证明组题面](../../projects/冒烟·L3-1f/tasks/review/V1C06.md#L84)列明⑤法人身份证，R025 明确区分已附身份证和缺失查询截图。
- 反向也核到。⑤ V1C10:O1、O3 未匹配，[该章题面](../../projects/冒烟·L3-1f/tasks/review/V1C10.md#L238)列出④ G03 的 Q12 和 G04 的 Q10。[R022、R172、R492](../../projects/冒烟·L3-1f/answers/review/V1C10.txt#L47)承认已附营业执照或认证证书，仍提示年检证明、企业资质副本等缺项。⑦仍按原位置提醒，没有把别处附入当成本格已补齐。
- **七组查询保留，三项覆盖判断有误。** [G01、G02、G05–G09](../../tests/fixtures/l3-1-fix5/desktop/query.log)共 10 个不同台账号，R461 归两组但只判 1 次。7 条待提供。[R539–R541](../../projects/冒烟·L3-1f/answers/review/V1C06.txt#L21)把同一张通用 Q14 判为三项均满足。[实图](../../tests/fixtures/l3-1-fix5/desktop/render-main/page-19.png)只写“未发现失信记录”，没有逐项查询结果，不能据此确认三项均覆盖。[⑥](../../tests/fixtures/l3-1-fix5/desktop/23-six-seven-groups.jpg)和[⑦](../../tests/fixtures/l3-1-fix5/desktop/27-seven-query.jpg)仍各有 7 条查询提醒。两页各 28 处原件提醒，④ 8 处、⑤ 20 处，按位置、标题和提示[逐条核对一致](../../tests/fixtures/l3-1-fix5/desktop/warning-ui.json)。

### ⑤ 带入与财报实件

- [未过滤打开](../../tests/fixtures/l3-1-fix5/desktop/10-empty.jpg)，[负责人甲一、数据对接甲二、负责人简历甲一](../../tests/fixtures/l3-1-fix5/desktop/11-people.jpg)。在类似项目一览表首行选 [C12 演示商机分析数据服务（模拟）](../../tests/fixtures/l3-1-fix5/desktop/12-C12.jpg)。[带入](../../tests/fixtures/l3-1-fix5/desktop/13-filled.jpg)、[预览](../../tests/fixtures/l3-1-fix5/desktop/14-preview.jpg)、[保存草稿](../../tests/fixtures/l3-1-fix5/desktop/15-saved.jpg)、退到进度再[重开](../../tests/fixtures/l3-1-fix5/desktop/17-reopened-preview.jpg)均正常，无白屏。全程搜索为空、全部章节，保存前两次均关闭资料库写回。[界面核对](../../tests/fixtures/l3-1-fix5/desktop/ui-check.json)与[九格回读](../../tests/fixtures/l3-1-fix5/desktop/row-comparison.json)确认值、来源、主体与 e 一致。分组行变化使总表人员从第 2、4 行移到第 1、2 行。原件 27 处，[保存至合册](../../tests/fixtures/l3-1-fix5/desktop/compare.json)选用未变。
- **财务备注通过，F04 未自动附入。** [写作第 110–125 行](../../projects/冒烟·L3-1f/answers/write/V1C10.txt#L110)仅表外两处原件，财务表九个备注格均为“【备注】”，[主稿第 48 页](../../tests/fixtures/l3-1-fix5/desktop/render-main/page-48.png)和[第 49 页](../../tests/fixtures/l3-1-fix5/desktop/render-main/page-49.png)没有表内原件图。本次未触发写作拒收，三次拒收路径见上方专项。
- [⑤ 原答](../../projects/冒烟·L3-1f/answers/holes/originals.txt#L21)将 O1 写成 `Q10:Q10`，O6、O7 均写成 `F04:F04`。[题面](../../projects/冒烟·L3-1f/tasks/holes/originals.md#L446)要求编号后写页号，整份则写 `L:资料编号`。[既有校验](../../bid/placement.py#L159)未采纳这三条，按原有占位核对流程留给⑤处理，没有追加调用或猜页。[⑥](../../tests/fixtures/l3-1-fix5/desktop/25-six-finance.jpg)和[⑦](../../tests/fixtures/l3-1-fix5/desktop/29-seven-finance.jpg)财报两处都只显示“未匹配”。[R057、R289、R503、R505](../../projects/冒烟·L3-1f/answers/review/V1C10.txt#L51)均待提供。主稿无 F04、无年份节，未出现 e 的具体缺年提醒。
- **仅本地副本对照。** [脚本](../../tests/fixtures/l3-1-fix5/desktop/control.py)复制 f，使用同一⑤改选逻辑，仅对 O6、O7 明确选 F04 第 1 页，无模型调用。重新合册后，[章节稿第 11 页](../../tests/fixtures/l3-1-fix5/desktop/render-control/page-11.png)在完整“2025 年财务审计报告”标题下只贴一次，宽 **150 毫米**。[第 12 页](../../tests/fixtures/l3-1-fix5/desktop/render-control/page-12.png)同名第二节写“详见 1.2”，表内无图。[⑤⑥⑦](../../tests/fixtures/l3-1-fix5/desktop/control.json)均提示缺 2023、2024，2025 仅选 1 页，需核对齐全性。这验证了选中后的版式、去重和缺年提示，未改变桌面项目。

### 其余回归项

| 项目 | 复验结果 |
| --- | --- |
| C12 页次 | [两个位置](../../projects/冒烟·L3-1f/answers/holes/originals.txt#L24)分别要求合同内容和双方全称、签订日期、签署盖章。重开仍为第 3 页和第 2、7 页。主稿 1.10.1 只建一个标题，仍单占[第 42 页](../../tests/fixtures/l3-1-fix5/desktop/render-main/page-42.png)。第 554 段按[占位出现次序合并](../../bid/assemble.py#L155)，依次为[内容 3](../../tests/fixtures/l3-1-fix5/desktop/render-main/page-43.png)、[双方及日期 2](../../tests/fixtures/l3-1-fix5/desktop/render-main/page-44.png)、[签章位置 7](../../tests/fixtures/l3-1-fix5/desktop/render-main/page-45.png)，各一次，无金额页、发票或其他合同。**页集合正确，顺序从 2、3、7 变为 3、2、7。** R292、R495 仍要求核对盖章与标注。 |
| 团队分节及简历 | 1.9.1 身份证件下甲一、甲二各一节，1.9.2 职业资格证书下只有甲一。类别三级、人名四级，[第 32 页](../../tests/fixtures/l3-1-fix5/desktop/render-main/page-32.png)和[第 33 页](../../tests/fixtures/l3-1-fix5/desktop/render-main/page-33.png)共三图，无空人名节或社保节。简历 O9–O11、O13–O15 [误借人员行号](../../projects/冒烟·L3-1f/answers/holes/originals.txt#L13)，均被拦下。O12 未绑定业绩，O16 答无资料，八处[原文保留](../../tests/fixtures/l3-1-fix5/desktop/word-context.txt)。**审查另有漏认**，[题面第 92 行](../../projects/冒烟·L3-1f/tasks/review/V1C09.md#L92)显示甲二身份证已附，[R478](../../projects/冒烟·L3-1f/answers/review/V1C09.txt#L35)却说仅负责人已附。 |
| “详见”与目录 | 主稿第 19 页两处均指向 1.6.3.1，商务册指向 6.3.1。主稿第 156 页指向第 138 页 2.1.6，技术册第 85 页指向第 67 页 1.6。主稿、商务、技术分别渲染 380、73、309 页，[目录 296、48、246 项](../../tests/fixtures/l3-1-fix5/desktop/books.log)均相符，[书签及引用](../../tests/fixtures/l3-1-fix5/desktop/headings.json)无错号、无缺失。 |
| 原件章与内部编号 | 本轮仅 V1C06 为原件章，第 173–188 段仅标题、原图和两处引用。Q12 两页、Q10 一页、Q14 一页，均只出现一次。无空截图节、缺件话术或内部编号。**章外另有遗漏**，[授权书原答第 35 行](../../projects/冒烟·L3-1f/answers/write/V1C04.txt#L35)的 `[ R431]` 带空格，残留于[主稿第 12 页](../../tests/fixtures/l3-1-fix5/desktop/render-main/page-12.png)第 136 段。 |
| 同页双面、孤立括号 | [法人反面 2、正面 1](../../tests/fixtures/l3-1-fix5/desktop/render-main/page-11.png)分别入格。授权代表两面均为 A:1，[⑤](../../tests/fixtures/l3-1-fix5/desktop/18-identity.jpg)、⑥⑦各两条确认提示，不裁切、不贴图，第 141、142 段保留占位。主稿、两分册、电子合一[四份 Word](../../tests/fixtures/l3-1-fix5/desktop/verification.json)均无孤立“】”、未配平“【”或图后多余“】”。主稿 20 处未插图占位均保留，12 张原件图来源与[实际位置](../../tests/fixtures/l3-1-fix5/desktop/geometry.json)逐一核实。 |

[32 张桌面截图索引](../../tests/fixtures/l3-1-fix5/desktop/screens.json)与测试证据均在本地 tests/。按[运行前后清单](../../tests/fixtures/l3-1-fix5/desktop/diff.json)，既有项目文件未变，项目区仅新增冒烟·L3-1f。library、真实 wiki、eval 分别 381、42、21 个文件，均无变更。未处理其他切片或 B1，未暂存或提交 Git。**停在⑦，等待审核。**

## 第三段审核（Claude，2026-12-17）

Claude 复跑了全部 14 组，均通过。Q2 补修已核对：`write_check` 遇到表格错误时会保留章稿，只按最终稿记录被拒的格；被拒格不进入 ⑤，不插图，⑥⑦ 按位置提醒，“三次都被拒”的端到端测试已覆盖。

**本片三项均通过**：④ 的 9 个证明组都保存了判断；财务表备注格没有图；⑥ 双向都能看到别处已附的实件。fix4 已通过的各项没有回退（⑤ 不白屏、C12 三页、团队分节、汇总项、详见、原件章、同页双面、括号）。

**L3-1 收尾前还剩三处小问题（代码）**：
1. **台账编号残留进终稿**：授权书写作原答第 35 行写成 `[ R431]`（括号内有空格），清理时没去掉，主稿第 12 页第 136 段可以看到。`write_check` 也没拦下，因为 `R\d{3,}` 仍能匹配。应在写作校验中拒收格式不合格的编号标记并重问（只认 `[R123]`），不要在合册时放宽清理去猜。另加一道合册前检查：终稿里不得出现 `R\d{3,}` 形式的内部编号，出现就在 ⑦ 提醒。
2. **C12 页序变成 3、2、7**：同一份合同被两个位置分别要求（内容页；双方、日期、签章页）时，合并后按占位先后排列。合同页应当按页码升序放，即 2、3、7。
3. **⑤ 答卷格式错误显示成“未匹配”**：O1 写成 `Q10:Q10`，O6、O7 写成 `F04:F04`，被校验拒收后显示“未匹配”，和真正没有资料分不开。⑤ 是一次整包判断、不重问（原设计如此），这条可以保留，但页面和 ⑥⑦ 应显示“答卷格式无效，请人工选择”，与“资料库没有”分开。

**移交写作与审查一致性切片**：R539～R541 把只写“未发现失信记录”的通用 Q14 判为三项都满足；R478 漏认了甲二的身份证；R139、R372 在错误的章里找材料。
