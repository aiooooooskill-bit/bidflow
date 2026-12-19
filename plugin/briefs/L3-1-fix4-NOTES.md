# L3-1-fix4 第一段核实、修复与验证

2026-12-17，停在第一段，等待 Claude 审核。未发布 wiki，未启动桌面复验。

| 验收项 | 结果 |
| --- | --- |
| ⑤ 未过滤带入 C12，保存、关闭、重新打开 | React 组件与 Python 保存链路通过。修复前首行带入抛 TypeError，修复后即时、重开和合册页次均为 2、3、7。缺锚点时⑤⑥⑦文字一致。DSH 实机留到第三段。 |
| 固定回放冒烟·L3-1d | 8 个截图组降到 7 个，R473 同时在投标人和法定代表人两组。②一条、⑥一个结论，⑥⑦各 7 条截图提醒。 |
| 本地 Qwen | 3 份文件各 2 轮，共 48 包，每包只调用一次。冒烟两轮均 7 组，邮储两轮均拆出 6 项公示查询。**嘉兴两轮均误写信用报告，且嘉兴和邮储的第二轮共 35 条未过归章校验。** |
| 回归 | 原 11 组 297 项及新增 2 组 13 项全部通过。另从各专项原入口直接运行 83 项通过，已重建客户端。 |

本地证据在 [fix4 目录](../../tests/fixtures/l3-1-fix4/)。[改动对照](../../tests/fixtures/l3-1-fix4/changes.patch)保留源码和测试知识页的前后差异。

## P1 ⑤ 即时预览和重开

fix3 的保存记录写入了模型选择的 `caseAnchors`。原组件在扫描整张表时仍访问 `position.casePages[id]`，空表没有编号，所以首次渲染正常。带入 C12 后访问不存在的映射。重开时即使最后会展示已保存的 `selected`，渲染中也要先算预览，仍会报错。

- [修复前失败日志](../../tests/fixtures/l3-1-fix4/before-ui.log)记录了 `Cannot read properties of undefined (reading 'C4978d2e40ae0')`，调用栈经过 `tablePreview` 和 `OriginalPositions`。
- [页面测试](../../tests/fixtures/l3-1-fix4/preview.test.mjs#L50)用 d 副本重建空表，与 fix3 留存的[空表和三个位置](../../tests/fixtures/l3-1-fix3/desktop/preview-input.json)逐字段对照。沿用已有 React、React DOM 和 esbuild。由测试接管外层状态，完整渲染未过滤的 FillPage，触发一览表首行和 C12 对应控件的回调。五格绑定都在 `V1C11:2:1`。关闭“同时存入企业资料库”，把页面载荷送进 `save_fill`，丢弃页面状态，在新进程用 `fill_page` 读回，用新的页面实例渲染。
- [即时预览](../../tests/fixtures/l3-1-fix4/projects/预览-正常/preview.html)和[重开页面](../../tests/fixtures/l3-1-fix4/projects/预览-正常/reopened.html)的 O4–O6 均为 2、3、7。后端取到的四项出处依次为 3、2、2、7。按整表跟随、同页去重的行为保持不变。用副本生成的[主稿记录](../../tests/fixtures/l3-1-fix4/fixed-word.json)核对了实际进图的文件和页序，PDF 从零计为 1、2、6，三页均只放一次。
- [缺页测试](../../tests/fixtures/l3-1-fix4/projects/预览-缺/preview.html)只在测试进程移除 C12 的“合同内容”出处。⑤在保存前即显示“合同名（C4978d2e40ae0）缺少页次依据：合同内容”，不给部分页或建议页。保存后与[⑥](../../tests/fixtures/l3-1-fix4/projects/预览-缺/six.json)、[⑦](../../tests/fixtures/l3-1-fix4/projects/预览-缺/seven.json)逐字核对。还测了同位置三份合同、越界页、缺多项、首页及附票令牌。[修复后日志](../../tests/fixtures/l3-1-fix4/after-ui.log)

### 前端字段核对

检查了 `plugin/preview/src`、插件宿主和重建产物，见[源码命中](../../tests/fixtures/l3-1-fix4/fields.log)与[构建核对](../../tests/fixtures/l3-1-fix4/verification.log)。发现的失效访问是原来的两处 `casePages`。

| 字段及位置 | 核实结果 |
| --- | --- |
| OriginalPositions.jsx 原 16、18 行的 `casePages` | 已删除。现在 16–20、81–90、108 行只按绑定编号读取 `casePreviews[id].choice` 或 `.issue`。每份合同的可用页、发票选择和缺项文案由后端给出。改选候选也用同一结果。客户端中 `casePages` 为 0 处。 |
| `caseAnchors`、`invoice`、`invoiceToken` | 锚点仍是后端位置依据。前端不查识别出处，也不从合同默认页推断自动选页。手动改选仍使用候选的 `count/pages/invoices/invoiceToken`，与 originals.py 的目录和 placement.py 的校验一致。 |
| `personRows`、`documentTypes`、`documents` | OriginalPositions.jsx 12、22 行有效。placement.py 142–155、228–235、480–481 以答卷行号、类型生成可用证件编号。前端按行与编号取候选，无须推断证件类型。三个真实人员位置也随整页渲染。 |
| 其他 `documents` | DeliveryPages.jsx 54–69、153 的人员证件清单和 304 的资质清单分别来自 delivery.py 的人员选择及审查页。230、301 是弹窗状态。LibraryPages.js 231、LibraryRecords.js 93、106–108 读的是人员档案证件识别映射，library_manage.py 346、562 起仍提供。均有效。 |
| `originals/originalOptions`、`labels/selected/manual/prefilled/suggestion/skip/usable/paused/status/warning` | WrittenPages.js 202–205、555、795–797 和 OriginalPositions.jsx 64–111 与 written_pages.py 126–194、placement.py 515–534 一致。缺发票仍按合同发票字段展示，⑥⑦由后端合并 `missingInvoice` 与缺项。 |
| `proofs`、`attached`、`entries`、`skip_reasons` | 未发现遗留的单组编号访问。②原来只显示条目，现展开行补显 `proofs[no].title` 原答标题栏。目录中的条目与随表归属不拆号。④仍读按组生成的 `row.entries` 和 `section_title`。②不响应理由仍按台账号读取。 |
| `no_originals/use/refs/placements/assess/gap`、`originalOnly/warnings` | OrganizationPages.js 211–219、248–284、305–316 对照 organization.py 240–265，免交、选用、部分缺件和引用均有效。DeliveryPages.jsx 122、188、258–261、332–333 仍按审查组和提醒字段显示，⑥将主体资料另列。 |

## P2 一条台账对应多个证明组

原答 a08 把两个查询对象用顿号串成一个标题，原程序以整个标题求键，G06 因而独立。即使只把答卷改为全角分号，旧程序仍产生 8 组。[原版回放](../../tests/fixtures/l3-1-fix4/before-fixed.log)与[修复后对照](../../tests/fixtures/l3-1-fix4/after-fixed.log)各保留了原答和改分隔符两次结果。

[历史扫描](../../tests/fixtures/l3-1-fix4/punctuation.json)含 202 份归章答卷、6,730 行，296 个证明标题中有 21 个含顿号、0 个含全角分号。4 行在标题栏外用了全角分号，其中包括不响应理由。新格式仅对“证明”“新增原件”的第三栏保留全角分号。模型判断哪些材料能独立核验，同组配套件仍用顿号。未发现需要更换分隔符的冲突。

```text
R473: 证明 V1C07 | 资格 | 投标人 中国裁判文书网 贪污行贿查询截图（2023年1月1日至今）；法定代表人 中国裁判文书网 贪污行贿查询截图（2023年1月1日至今） | 无发票
```

一行仍共用一个归章位置、用途和发票要求。程序先拆标题，拒收空段及按既有键重复的段，再逐个按“用途、仅统一空白和宽标点的标题、发票要求”归组。“同 R编号”承接完整答案。没有按网站、角色、日期或标题中的词猜分组，没有把顿号旧答转换成新答。原答的顿号现在也只表示一个组。未加迁移、兼容分支或额外模型步骤。

### 固定回放与影响

从 d 的目录原答重新生成目录。归章仅改 [a08 的一个分隔符](../../tests/fixtures/l3-1-fix4/a08-fixed.txt)。④固定答卷[删除消失的 G06 并顺移 G07–G11 编号](../../tests/fixtures/l3-1-fix4/p01-fixed.txt)，保留其他组判断。重新展开写作底稿，回放⑤和⑥原答。[逐组结果](../../tests/fixtures/l3-1-fix4/fixed-replay.json)中投标人 G02 挂 R021、R473、R547，法定代表人 G03 挂 R022、R473、R548。其余五组 G06–G10 对应 R549–R553。通用 Q14 仍未被当成实件。

| 环节 | 实际行为与验证 |
| --- | --- |
| ② 目录 | 同一章的 `entries` 只挂一次。保留模型原写的四栏，在[展开行](../../tests/fixtures/l3-1-fix4/outline-page.html)同一编号下看到两个标题。新增原件仍建一章，章内各组独立。原件章间人工移动、原文指定、重排保留证明字段，移出时清掉原挂接。 |
| ④ 选材 | 首次出现的每个键各出一组，组名使用该段原写法。各组均带同一条完整原文，题面限定只核本组。重复章复用首组。已核对[投标人组](../../tests/fixtures/l3-1-fix4/V1C07G02.html)和[法定代表人组](../../tests/fixtures/l3-1-fix4/V1C07G03.html)都能查到 R473。组仍并入原选材批次。 |
| ⑤ 原件 | 按选材组读来源，重复的同用途、同一来源只计一次，避免同名预填误判为多份。不同来源或用途不合并。随表位置和证件仍按原答核对。 |
| ⑥ 结论与复审 | [审查题](../../tests/fixtures/l3-1-fix4/review-prompt.md)分列两组的要求、实际附入材料或“无”。R473 只在 V1C07 任务的待答列表出现一次。固定原答回放后 349 条结论，R473 一条“待投标人提供”。定向复审只列选中编号，不带入其他组的缺口文字。没有重新调用审查模型。 |
| ⑥⑦ 提醒 | 各按证明组编号计数，截图各 8 → 7。原件提醒各 24 → 23，其中④ 9、⑤ 14。另有 23 条主体提醒在⑥单列，所以⑥接口全部提醒为 46。对共享条目，仅登记补件不能清掉全部缺口，须有“满足”结论才能按该条抵扣。单组保留原逻辑。 |
| 同条分年度 | 嘉兴第一轮 R320 把三年报告分成三组。若每组都用整条摘要，已选 2025 的组还会报缺 2023、2024。校验共享条目时取模型给本组的标题，保留其他独立条目的摘要。专项中只选 F04 后仅前两组报缺。 |
| 首放与“详见” | [references.py 57 起](../../bid/references.py#L57)按优先级、文件和物理页确定首放，不依赖 R 编号，无须修改。模拟两组共用 Q14 得[一张图、一个 REF](../../tests/fixtures/l3-1-fix4/same-file.json)。跨册倒序复用两组时，Q10 一页、Q12 两页只在首册，主稿两个 REF 均指对书签，第二册零插图、两处“详见 《册1》”，见[记录](../../tests/fixtures/l3-1-fix4/references.json)。d 副本主稿自身 4 处 REF 均有书签。模拟插图仅检验首放和引用。 |

固定链路的归章 10 包、选材 2 包、占位 9 包（含原件 1 包）、审查 21 包，与 d 相同。未改变批大小或重问上限。

## 其余七份文件的原文与答法

[原文汇编](../../tests/fixtures/l3-1-fix4/sources.txt)逐项列出源件单元和台账号，[核对清单](../../tests/fixtures/l3-1-fix4/audit.log)含文件覆盖情况。七份文件的单元文件与本地历史夹具逐字节相同。嘉兴取原项目 run4 台账，浦发取 P2浦发（与“浦发”单元相同），撮合包 1 取现有项目的 742 条，排除历史压力测试另加的 R900。以下为原文摘句及建议写法。

### 上海银行、撮合两包

上海银行 U0050、U0717 写明“3.1.1 提供2023年1月1日至今，投标人在中国裁判文书网（http：／／wenshu.court.gov.cn／）有关‘贪污行贿’的查询截图并加盖公章，且无不良记录。3.1.2 提供2023年1月1日至今，法定代表人在中国裁判文书网（http：／／wenshu.court.gov.cn／）有关‘贪污行贿’的查询截图并加盖公章，且无不良记录。”

撮合两包原文用“供应商在中国裁判文书网”和“法定代表人在中国裁判文书网”，同样要求两份。U0054 又写“3.2以下内容以招标代理机构查询结果为准”。索引里仅写“供应商未被列入信用中国网站……‘失信被执行人’名单”等条件。

| 文件 | 已分开的台账及来源 | 建议 |
| --- | --- | --- |
| 上海银行 | U0050、U0717、U0901–0902。R027/394/462 对单位，R028/395/463 对法定代表人 | 各答 R473 示例中对应的一个完整标题。U0903–0907 明写“查询截图并加盖公章”，R464–468 分别交五项，合计七组。 |
| 撮合包 1 | U0053、U0910、U1118–1119。R028/600/701 与 R029/601/702 | 单位统一为投标人，两种标题各复用三次。“同期”写回起止日期。U0909 的概述不另建组。 |
| 撮合包 2 | U0053、U0885、U1093–1094。R021/533/630 与 R022/534/631 | 同上。两包的代理查询名单不凭资格条件另建截图组。 |

同一源件单元可能产生两条台账。已经分开的一条只答本对象，合在一条时才写两个完整标题。另有“每个数据类别提供不少于5条数据样例，形式包括但不限于字段表、终端截图等”，属于样例形式，不能据此新增五个查询组。

### 浦发

U0548 R241 的“证明材料复印件（体现人数，另外提供在线查询的录屏视频，拷贝至U盘和响应材料一起递交）”与 U0553 R246 的“可通过受邀单位公司账号登陆电子税务局或人社网站查询社保的缴纳情况并录屏”指向同一核验内容。按要求收社保证明，录屏随 U 盘交付。两个可选查询渠道不拆成两张截图。未发现同条多对象查询截图。

### 嘉兴

U0018 R002 写“投标人未被‘信用中国’……列入严重失信主体名单、重大税收违法失信主体名单”，另列政府采购、失信被执行人两项。U0111 R034 明列“‘信用中国’（www.creditchina.gov.cn）信用报告、中国政府采购网（www.ccgp.gov.cn）《政府采购严重违法失信行为记录名单》查询截图、中国执行信息公开网（www.zxgk.court.gov.cn）列入失信被执行人名单查询截图并提供无处罚承诺书”，另有廉洁合作承诺书模板。

R034 仅为格式条目，已有原件章引用，不单独派归章题。本次将没有模板的原件章引用的格式原文带入归章题。R002 的查询凭证应按交件清单作答，信用中国两条件共用一份报告。建议标题栏为

```text
投标人 信用中国 信用报告；投标人 中国政府采购网 政府采购严重违法失信行为记录名单查询截图；投标人 中国执行信息公开网 失信被执行人名单查询截图
```

独立函件沿用现有《条款响应方式》和模板处理，未改承诺书规则。下文两轮实答均未正确识别报告。

### 邮储包 1 和包 2

包 1 U0699 R514 和包 2 U0704 R525 均写“投标人需提供营业执照副本、组织机构代码证书副本、税务登记证书副本（三证合一不用提供组织机构代码证副本和税务登记证副本）及本企业在‘全国企业信用信息公示系统’中公示的‘基础信息’、‘行政许可信息’、‘行政处罚信息’、‘列入经营异常名录信息’、‘列入严重违法失信企业名单（黑名单）信息’、‘公告信息’的查询截图。”

证照按主体适用情况列同组，另列六个查询标题。以三证合一为例，标题栏为

```text
营业执照副本；投标人 全国企业信用信息公示系统 基础信息查询截图；投标人 全国企业信用信息公示系统 行政许可信息查询截图；投标人 全国企业信用信息公示系统 行政处罚信息查询截图；投标人 全国企业信用信息公示系统 列入经营异常名录信息查询截图；投标人 全国企业信用信息公示系统 列入严重违法失信企业名单（黑名单）信息查询截图；投标人 全国企业信用信息公示系统 公告信息查询截图
```

- 包 1 U0746–0750 R552–556、包 2 U0751–0755 R563–567 写“投标人须提供以下内容的网站截图（若网站查询与相关承诺有冲突，以网站查询结果为准）”，依次为信用中国“失信被执行人名单”“重大税收违法案件当事人名单”、中国政府采购网“政府采购严重违法失信行为记录名单”、国家企业信用信息公示系统“严重违法失信企业名单”，均为近三年。四条明细各写一个完整标题。总述无新增交件时写明由明细承接。若一条台账覆盖四项，四个完整标题用全角分号连接，复用这四组。原文的“全国”和“国家”分别保留。
- U0700 / U0705 明示“投标人为事业单位的”，按主体条件选用，不能与企业六项叠加。U0436 / U0435 的“包括但不限于系统截图、由系统导出的数据库表结构及字段含义等”及 U0444 / U0449 的更新数量证明属于技术举证。按具体交付事项核对，不能按截图张数自动拆组。

## 本地 Qwen 两轮

模型 `ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF:IQ3_XXS`，仅请求 `http://127.0.0.1:8000/v1/chat/completions`，沿用上轮温度 0.25、low、原有输出上限。冒烟用 d 目录原答重建的归章前目录，嘉兴和邮储包 1 用 fix2 返工时的归章夹具副本，包含模拟主体。每轮全量归章，未缩小到目标条目。48 个独立响应均正常结束，未重问。已逐包核验题面、请求摘要、模型和编号。[任务记录](../../tests/fixtures/l3-1-fix4/qwen.log) · [原题与答卷](../../tests/fixtures/l3-1-fix4/qwen/) · [全部分组](../../tests/fixtures/l3-1-fix4/measure.log) · [逐条差异、非法编号及原答](../../tests/fixtures/l3-1-fix4/measure/)

| 文件 | 每轮包数 | 第一轮有效条目 | 第二轮有效条目 | 目标结果 |
| --- | ---: | ---: | ---: | --- |
| 冒烟·L3-1d | 10 | 282/282 | 282/282 | 两轮 R473 分两组，各与另外两条一致，查询共 7 组。R309、310 均随表 V1C11。 |
| 嘉兴 | 5 | 143/143 | 142/143 | R002 从历史一组改为 4 组、3 组。两轮均错把信用报告写成截图，第二轮还用顿号并列信用中国两项。组数相同不能说明凭证正确。 |
| 邮储包 1 | 9 | 268/268 | 234/268 | 两轮 R514 都是 1 组证照加 6 组截图。R552 首轮总述不单交，次轮写 4 个完整标题，逐个并入 R553–556，两轮均共 10 组查询。 |

**问题与变差处**

- 1,386 条中 1,351 条通过结构校验，35 条拒收。第二轮嘉兴 [a02 R134](../../tests/fixtures/l3-1-fix4/qwen/嘉/2/a02/answer.txt) 的“新增原件 V2”只有册号并漏用途。第二轮邮储 [a01](../../tests/fixtures/l3-1-fix4/qwen/邮一/2/a01/answer.txt) 把证明指向模板章，连同引用 3 条无效。[a05](../../tests/fixtures/l3-1-fix4/qwen/邮一/2/a05/answer.txt) 向夹具目录没有的 V2 新增正文，连同引用 26 条无效。[a09](../../tests/fixtures/l3-1-fix4/qwen/邮一/2/a09/answer.txt) 的 R634–638 只给册号 V1，5 条无效。历史返工嘉兴两轮、邮储第二轮均未触发重问，邮储首轮有 3 条需重问。本轮对拒收项保留原答和缺答列表，仅用有效行统计组数，未把部分结果报作整份通过。
- 共 9 条有效答卷使用全角分号分组，没有发现分号被用于标题内其他用途。嘉兴 R319 首轮认证证书拆三组，次轮合成一组。R320 首轮按 2023、2024、2025 三年拆，次轮合一。模型仍会改变交件粒度。
- 冒烟相对 d 固定答卷，首轮“营业执照”和“营业执照复印件”分出两组，R341 把可选形式的数据样例新增为原件章。次轮 R032 泛指的其他承诺另成一组。R308 两轮从证明组转为随表，不能把截图稳定外推到其他证明。邮储首轮 R022 随 V1C02 财务表，其余案例要求随 V1C03，出现错位，第二轮 R022 回到 V1C03。两轮 R514 都列出三证，未证明已按三证合一扣除两份。未用标题词表修正这些判断。
- 以上与历史答卷的差异含模型波动和题面变化，无法仅凭两轮确定因果。⑥⑦的 7 条提醒来自固定答卷端到端回放。Qwen 两轮实测到归章分组为止。

## 改动、回归与发布稿

| 文件和行号 | 改动 |
| --- | --- |
| [bid/placement.py](../../bid/placement.py#L255) 255–312、437、495–497、579 | 逐合同生成选择或缺项，保存、绑定、改选校验复用。合并相同用途及相同资质来源。 |
| [OriginalPositions.jsx](../preview/src/OriginalPositions.jsx#L8) 8–23、78–110 和 [OutlinePage.js](../preview/src/OutlinePage.js#L233) 233–239 | ⑤据后端结果显示页次与缺项，②单条显示组标题。已用 `npm run build` 重建 [client.js](../bidflow/client.js)，13,865,502 字节，[构建日志](../../tests/fixtures/l3-1-fix4/build.log)。 |
| [bid/build.py](../../bid/build.py#L160) 160–168、180–212、246–254、299–306、549–557 | 多标题校验、格式依据、单章新增及审查题。 |
| [bid/pick.py](../../bid/pick.py#L60) 11、60–108、178、201–204、392–410 | 每段独立归键，保留首个展示标题。共享条目按本组范围校验，审查逐组列实件。原有审计报告正则内容未增加，分组不读业务词。 |
| [bid/outline.py](../../bid/outline.py#L73) 73–106、123–135 和 [bid/interpret.py](../../bid/interpret.py#L244) 244–264 | 共用整条移动逻辑，调整目录和人工指定时同步原件归属。 |
| [bid/delivery.py](../../bid/delivery.py#L88) 88–93、121 | 共享条目补件后的提醒范围及分组财报校验。 |
| [test_fix4.py](../../tests/fixtures/l3-1-fix4/test_fix4.py) 36–221、[preview.test.mjs](../../tests/fixtures/l3-1-fix4/preview.test.mjs) 50 起、[suites.sh](../../tests/fixtures/l3-1-fix3/suites.sh#L27) 27–30 | 本地专项 10 项、前端 3 项。先产出固定数据，再渲染页面。 |
| [l3_wiki.py](../../tests/fixtures/l3_wiki.py) 6–21、[test_fix.py](../../tests/fixtures/l3-1-fix/test_fix.py#L256) 256–263、[test_fix3.py](../../tests/fixtures/l3-1-fix3/test_fix3.py#L179) 179–184 | 同一逐页选稿逻辑，测试 wiki 对照最新稿，真实 wiki 只对照日志已发布的逐页最新稿。8 页全核对。 |

首轮小测纠正了两个预期。Q12 为两页，两份原件应有三张图。占位任务须从写作原稿展开，已经补完的稿只剩 7 包，恢复正确输入后核到原来的 9 包。初版把目录证明字段改成数组，旧专项发现单行归章字段失配。最终保留统一的四栏答卷结构，在校验及归组时按同一函数拆标题，不识别两套结构。

全套首轮的两个回归也已修复。曾把整章缺口文字送进定向复审，带入未选 R418。现只列本题编号和实际附入情况。普通材料摘要也曾被要求提供证明条目编号，现只在明确证明组内校验共享编号。[两项单测复跑](../../tests/fixtures/l3-1-fix4/focus-fixed.log)后已重跑全套。

- `bash tests/fixtures/l3-1-fix3/suites.sh fix4-final` 的 [13 组结果](../../tests/fixtures/l3-1-fix3/fix4-final.results)均为 0。Python 155，L3-1 / fix / fix2 / 返工 / fix3 分别为 14 / 16 / 13 / 9 / 14，Node 55，L2 前端 12，补充 5，②页面 2，④页面 2，fix4 10，新增前端 3。共 310 项，失败 0。
- [各专项直接运行](../../tests/fixtures/l3-1-fix4/direct.results)共 83 项，属于上述 310 项的子集。[计数和源码摘要](../../tests/fixtures/l3-1-fix4/verification.log)核对了 Node 隔离工作区与最终产品文件。
- 唯一知识页改动为 [tests/fixtures/wiki/组织/条目归章.md](../../tests/fixtures/wiki/组织/条目归章.md#L13) 第 13、14、17、31 行。[发布稿](../../tests/fixtures/l3-1-fix4/wiki-drafts/组织/条目归章.md)与测试页逐字相同，附[改动理由](../../tests/fixtures/l3-1-fix4/wiki-drafts/改动理由.md)。真实页仍为 fix2，未发布。
- [开始清单](../../tests/fixtures/l3-1-fix4/before.log)与[结束清单](../../tests/fixtures/l3-1-fix4/after.log)逐项一致。已有项目 7,504 文件、资料库 381、真实 wiki 42、eval 21，均无增删、属性或内容变化。重跑使用本地副本和模拟材料。未访问禁用目录，未新增依赖，未点击或批准权限弹窗，未暂存或提交 Git。未处理 B1、授权书版式、情况表识别或按行区分合同。

**第一段到此停止，等待审核。**

## 第二段（Claude 审核，2026-12-17）

**结论：通过。`组织/条目归章` 已发布，log 记一笔。**

- **P1**：前端已不再读 `casePages`，`client.js` 里也搜不到。⑤ 只显示后端给的 `casePreviews[id].choice` 或 `.issue`，不在前端重算页次。前端字段清单逐项核过，没有再发现失效字段。新增的前端测试在修复前失败、修复后通过。
- **P2**：`proof_parts` 只按全角分号拆分标题栏，`proof_key` 不变，不读标题里的业务词。同一台账挂多组后，审查用 `shared_proof_entries` 只取本组的标题做校验，补件要等“满足”的结论才抵扣，避免一组补齐就把其他组的缺件一起消掉。固定回放结果为 7 组。
- **复跑**：发布前后 `suites.sh` 13 组都通过，逐页最新稿的对照在发布后也没有误报。
- **模型层**（不阻塞，复验时观察）：本地两轮有 35 条答卷格式不合格，正式流程会重问；嘉兴把“信用报告”写成了截图；粒度会波动（认证、财报有时拆开、有时合并）。

## 第三段（桌面复验）

**2026-12-17，冒烟·L3-1e 已合册，停在[⑦等确认](../../tests/fixtures/l3-1-fix4/desktop/35-pending.jpg)，未确认终稿。两项修复通过，整体复验未全过。** ⑤未过滤带入 C12、保存和重开均正常，预览与合册均为第 2、3、7 页。查询截图 7 种对应 7 组，⑥⑦各提醒 7 条。fix3 的 J 项原答回退，另见④逐件评估丢失和财报缩入备注格。

### 运行条件

- 重启 DeepSeek Harness，主进程从 45558 换到 87872。插件指向本工作区，真实 `组织/条目归章` 与 fix4 发布稿哈希相同。仅用本地 Qwen4-35B-A3B，已采到 DSH 到 `127.0.0.1:8000` 的连接。[启动与路由](../../tests/fixtures/l3-1-fix4/desktop/route.log) · [模型](../../tests/fixtures/l3-1-fix4/desktop/qwen.json)
- 16:32:29 从 d 的源件副本[新建 e](../../tests/fixtures/l3-1-fix4/desktop/01-config.jpg)，[源件哈希](../../tests/fixtures/l3-1-fix4/desktop/source.sha256)和 [1,073 个解析单元](../../tests/fixtures/l3-1-fix4/desktop/template-boxes.json)与 d 一致。冒烟甲科技有限公司（模拟），停点④⑤⑦，数据集不用，投标日期留空。[③确认冒烟甲代表](../../tests/fixtures/l3-1-fix4/desktop/04-representative.jpg)，[主体、代表编号和证件版本](../../tests/fixtures/l3-1-fix4/desktop/meta-rep.json)与 d 一致。④未人工改选。
- 本轮 553 条台账、3 卷 25 章。目录把基本资料拆章，一览表单列 V1C11，另建了“响应文件电子版”一卷。以下按源件位置对应，不沿用 d 的台账号和章节号。[运行过程](../../tests/fixtures/l3-1-fix4/desktop/watch.log)

### ②④ 查询截图与选材

**7 种对应 7 组，没有多出合并组。** d 的 R473 按 U0836 对应 e 的 R444。U0050 本轮也合成了一条 R015。[R015 原答](../../projects/冒烟·L3-1e/answers/assign/a01.txt#L9)和 [R444 原答](../../projects/冒烟·L3-1e/answers/assign/a08.txt#L14)都用全角分号。②展开 V1C06，[R015、R444 各占一行](../../tests/fixtures/l3-1-fix4/desktop/08c-all.txt#L166)，每行两个标题。[目录截图](../../tests/fixtures/l3-1-fix4/desktop/08d-R444.jpg) · [原文](../../tests/fixtures/l3-1-fix4/desktop/query-sources.txt) · [逐组对照](../../tests/fixtures/l3-1-fix4/desktop/query.json)

| ④ V1C06 | 对象与查询事项 | 台账 |
| --- | --- | --- |
| [G01](../../tests/fixtures/l3-1-fix4/desktop/05b-bidder-detail.jpg) | 投标人，裁判文书网贪污行贿 | R006、R014、R015、R444、R518 |
| [G02](../../tests/fixtures/l3-1-fix4/desktop/06b-legal-detail.jpg) | 法定代表人，裁判文书网贪污行贿 | R006、R014、R015、R444、R519 |
| G03 | 信用中国，失信被执行人 | R016、R520 |
| G04 | 信用中国，重大税收违法失信主体 | R016、R521 |
| G05 | 信用中国，政府采购严重违法失信行为记录名单 | R016、R522 |
| G06 | 国家企业信用信息公示系统，经营异常名录 | R016、R523 |
| G07 | 国家企业信用信息公示系统，严重违法失信名单（黑名单） | R016、R524 |

**④ 有选材信息丢失。** R006、R014 通过“同 R015”继承两组，R016 一条分五组。分组正确，但 [p01 首答第 87 行起](../../projects/冒烟·L3-1e/answers/pick/p01.txt#L87)将 G01–G08 组号单写成小标题，下面各判断行没带组号。按[逐行校验](../../bid/pick.py#L207)，5 条 Q14 不适用、1 条 Q12 适用和 1 条 Q15 不适用均未保存，具体缺口也未保留。[这 8 组](../../tests/fixtures/l3-1-fix4/desktop/pick-format.json)均显示“推荐候选均不适用”，评估数 0。流程重问只列了 9 个正文节，未补问证明组。通用 Q14 没有被用作专项截图。G08 的 Q12 未选入④，⑤另在 V1C10:O3 匹配 Q12 第 1、2 页。V1C06 [汇总项](../../tests/fixtures/l3-1-fix4/desktop/07c-exempt.jpg)已保存“本组无需原件”和理由。

### ⑤ 未过滤带入、保存和重开

- **白屏复验通过。** 从[未过滤的⑤](../../tests/fixtures/l3-1-fix4/desktop/10-empty.jpg)进入，未使用字段搜索或章节过滤。组成表第 2 行负责人甲一、第 4 行首名成员甲二，负责人简历甲一。直接在[一览表首行](../../tests/fixtures/l3-1-fix4/desktop/13-first-row.jpg)打开业绩库，对 [C12 演示商机分析数据服务（模拟）](../../tests/fixtures/l3-1-fix4/desktop/14-C12.jpg)点“带入本项目”。[首行](../../tests/fixtures/l3-1-fix4/desktop/15-filled-row.jpg)五格带入，余下四行未填。[即时预览](../../tests/fixtures/l3-1-fix4/desktop/16-preview.jpg)为“第 2、3、7 页”，状态“已选 · 待保存”。
- 点[保存草稿](../../tests/fixtures/l3-1-fix4/desktop/17-saved.jpg)，确认已保存。关闭⑤回到[进度页](../../tests/fixtures/l3-1-fix4/desktop/18-closed.jpg)，再[重开⑤](../../tests/fixtures/l3-1-fix4/desktop/19-reopened.jpg)，28 处原件占位正常加载。[同一位置](../../tests/fixtures/l3-1-fix4/desktop/20-reopened-preview.jpg)仍显示第 2、3、7 页，状态“本主体 · 已确认”。带入、保存、重开全程未白屏。重开时资料库写回会重新勾选，每次保存前均[取消勾选](../../tests/fixtures/l3-1-fix4/desktop/23-confirm-local.jpg)。随后[保存并审查](../../tests/fixtures/l3-1-fix4/desktop/24-review-start.jpg)。[界面核对](../../tests/fixtures/l3-1-fix4/desktop/ui-check.json)记录搜索空值、全部选中和页次。[九格回读](../../tests/fixtures/l3-1-fix4/desktop/row-comparison.json)的值、来源、主体均与 d 相同，表号及分组行有变化。
- **H 取页依据。** [一览表题面](../../projects/冒烟·L3-1e/tasks/holes/originals.md)含 U0908 表后注和 U0511 评分依据，R290–292、R477 均随 V1C11。[原答](../../projects/冒烟·L3-1e/answers/holes/originals.txt#L22)只设一个 O1 覆盖五行。C12 合同内容、双方全称、签订日期、签署盖章对应 3、2、2、7 页。[后端候选](../../tests/fixtures/l3-1-fix4/desktop/empty-table.json)和[保存结果](../../tests/fixtures/l3-1-fix4/desktop/saved.log)均为 2、3、7，未手工改选。
- **J 原答回退，校验拦住了错误行号。** [原件题](../../projects/冒烟·L3-1e/tasks/holes/originals.md#L270)只给 V1C09 总表 O1–O5 可用人员行号。负责人简历 O6–O9 答“资料库没有”。[主要人员简历 O10–O13](../../projects/冒烟·L3-1e/answers/holes/originals.txt#L15)却均答“随表人员”并借用 4、5、6 行。[校验后](../../tests/fixtures/l3-1-fix4/desktop/resume-answers.json)这四处为“资料库没有”，未匹配。

### ⑥ 审查和⑦合册

[⑥桌面](../../tests/fixtures/l3-1-fix4/desktop/26-six.jpg)共 352 条，满足 208、待投标人提供 114、线下办理 27、不满足 3。17:20:51 [生成 Word 完成](../../tests/fixtures/l3-1-fix4/desktop/25-assembled.jpg)。[主草稿](../../projects/冒烟·L3-1e/out/docx/响应文件草稿.docx) · [三份分册、电子合一及递交清单](../../projects/冒烟·L3-1e/out/docx/草稿/) · [合册核验](../../tests/fixtures/l3-1-fix4/desktop/desktop-audit.json)

- [审查题](../../projects/冒烟·L3-1e/tasks/review/V1C06.md#L74)分列七组，每组实际附入均为“无”。[涉及的 12 个不同台账号](../../tests/fixtures/l3-1-fix4/desktop/query.log)各有一条“待投标人提供”结论。R015、R444 各挂两组，R016 挂五组，均未重复判定。[⑥截图](../../tests/fixtures/l3-1-fix4/desktop/27b-six-seven-groups.jpg)和[⑦截图](../../tests/fixtures/l3-1-fix4/desktop/31-seven-query.jpg)各有 7 项查询提醒。未用 Q14 替代，主稿无空截图小节。没有实际专项截图可供验证重复插图。
- [两页原件提醒](../../tests/fixtures/l3-1-fix4/desktop/warning-check.json)各 25 处，④来源 9、⑤来源 16。按位置、标题和提示文字与[桌面逐项比对](../../tests/fixtures/l3-1-fix4/desktop/warning-ui.json)，两页各 25 项均核到。⑥另列的主体信息缺项不计入原件数。
- **认证材料的审查与实件不一致。** [R289、R533](../../projects/冒烟·L3-1e/answers/review/V1C06.txt#L8)按④ G08 的空选择判三项均未附。实际⑤ V1C10:O3 带入的 Q12 两页已在[主稿第 38 页](../../tests/fixtures/l3-1-fix4/desktop/render-main/page-38.png)出现，信息安全管理体系认证有实件，另两项仍缺。该组应提醒，但“均未附”与整册不符。

### fix3 已过项复核

段号按主稿 `word/document.xml` 自 1 起算，含表格内段落。下表渲染页按 LibreOffice 主稿计，合同页按业绩库连续页次计。

| 项目 | 实测 |
| --- | --- |
| H 一览表后附页 | **通过。** [一览表首行](../../tests/fixtures/l3-1-fix4/desktop/render-main/page-40.png)后只建一个 [1.11.1 项目标题](../../tests/fixtures/l3-1-fix4/desktop/render-main/page-43.png)，标题仍单占一页。第 593 段依次是[双方与日期 2](../../tests/fixtures/l3-1-fix4/desktop/render-main/page-44.png)、[服务内容 3](../../tests/fixtures/l3-1-fix4/desktop/render-main/page-45.png)、[签章位置 7](../../tests/fixtures/l3-1-fix4/desktop/render-main/page-46.png)，各一次，无金额页、其他合同或发票。[R292、R477](../../projects/冒烟·L3-1e/answers/review/V1C11.txt#L9)列明三页，仍要求核对内容、关键标注等。取页通过不等于模拟材料满足评分条件。 |
| I 团队分节 | **通过。** 1.9.1 身份证件下，[甲一](../../tests/fixtures/l3-1-fix4/desktop/render-main/page-28.png)与[甲二](../../tests/fixtures/l3-1-fix4/desktop/render-main/page-29.png)各一节。1.9.2 职业资格证书下只有甲一。三图在第 290、292、295 段，各一次。两类均用三级标题，人名四级。缺件留在第 296、297 段，未建空人名节或社保节。 |
| J 简历取件 | **原答未通过，拦截与提醒通过。** 上述四处错误行号没有带入总表证件。[主稿第 33 页](../../tests/fixtures/l3-1-fix4/desktop/render-main/page-33.png)第 430–433 段原样留空，[⑥](../../tests/fixtures/l3-1-fix4/desktop/29b-six-years.txt)及[⑦](../../tests/fixtures/l3-1-fix4/desktop/33-seven-resume.jpg)均有四条未匹配。负责人简历及业绩第 364–367 段也保留占位。 |
| K 汇总项 | **通过。** V1C06 的 R133、R440、R018 共用汇总项，④保存免交理由，[⑥⑦各计 0](../../tests/fixtures/l3-1-fix4/desktop/notices.log)。V1C06G08 认证、V2C03G01 货物来源证明在两页各计 1。 |
| “详见”编号 | **通过。** 主稿 5 处，商务 1、技术 4、第三册 0。逐处核对见下。 |
| 原件章无内部文字 | **通过。** [1.6 第 154 段](../../tests/fixtures/l3-1-fix4/desktop/render-main/page-15.png)和 [2.3 第 3789 段](../../tests/fixtures/l3-1-fix4/desktop/render-main/page-339.png)都只有章标题，各独占一页。无内部编号、分隔线、缺件说明或审核文字。全文两处“补充说明”在 1.17.1 与 3.1.1.1 普通正文。 |
| 年份标题 | **通过。** 第 673 段 [1.14.1 2025 年财务审计报告](../../tests/fixtures/l3-1-fix4/desktop/render-main/page-52.png)完整，五份 Word 均未检出残缺年月开头的标题。 |
| 同页双面 | **通过。** 授权书有四个粘贴位。[法人两面](../../tests/fixtures/l3-1-fix4/desktop/render-main/page-11.png)按反面第 2 页、正面第 1 页分别入格。[被授权人](../../tests/fixtures/l3-1-fix4/desktop/render-main/page-12.png)两面都答 A:1，[⑤](../../tests/fixtures/l3-1-fix4/desktop/21-identity.jpg)、[⑥](../../tests/fixtures/l3-1-fix4/desktop/28b-six-faces.jpg)、[⑦](../../tests/fixtures/l3-1-fix4/desktop/32-seven-identity.jpg)均提示请人确认、不裁切。未贴 A，第 126、127 段保留原占位。 |
| 孤立括号 | **通过。** [五份 DOCX](../../tests/fixtures/l3-1-fix4/desktop/verification.json)的正文、页脚和批注均无孤立右括号、未配平左括号或图后多余的 `】`。15 处未能插入的占位均保留原文。 |
| 三年财报 | **缺年提醒和取页去重通过，版式回退。** [⑤](../../tests/fixtures/l3-1-fix4/desktop/23-finance.jpg)、[⑥](../../tests/fixtures/l3-1-fix4/desktop/29b-six-years.jpg)、[⑦](../../tests/fixtures/l3-1-fix4/desktop/34-seven-finance.jpg)均提示缺 2023、2024，2025 仅 1 页。[R039、R288、R532](../../projects/冒烟·L3-1e/answers/review/V1C14.txt#L7)未认定已经齐全。第 706、711 段保留两年占位。F04 第 1 页只放一次，在第 716 段。 |

**财报实件位置。** [写作答卷](../../projects/冒烟·L3-1e/answers/write/V1C14.txt#L35)又在“总负债”的备注格里放了 2025 年原件占位。O1、O5 都选 F04，第 52 页的年份节只写“详见 1.14”，[第 53 页](../../tests/fixtures/l3-1-fix4/desktop/render-main/page-53.png)备注格实际放图。按[表内原位优先](../../bid/assemble.py#L118)和[同页只放一次](../../bid/references.py#L57)的现有行为，图片从 d 的 150 毫米宽缩至 [25.5 毫米](../../tests/fixtures/l3-1-fix4/desktop/finance.json)，正文难以辨读。引用编号与父章相符，但没有直接指向该表格。

### 引用与范围

| 主稿引用段 | 主稿目标 | 分册目标 | 主稿渲染页 |
| --- | --- | --- | --- |
| 674 | 1.14 近年财务状况表所在章 | 商务 14 | 52 → 52，图在 53 |
| 2944、3171 | 2.1.1.1.8.6 数据同步部署手册 | 技术 1.1.1.8.6 | 249、272 → 200 |
| 3141、3156 | 2.1.3.1 技术支持服务方案 | 技术 1.3.1 | 268、269 → 237 |

- [多级编号、书签、REF 显示值和标题](../../tests/fixtures/l3-1-fix4/desktop/headings.json)一致，引用文字在渲染稿的出现次数与域数相符。[主稿 343 页、268 个标题](../../tests/fixtures/l3-1-fix4/desktop/render-main/pdf-outline.json)，[商务 159 页、132 个标题](../../tests/fixtures/l3-1-fix4/desktop/render-business/pdf-outline.json)，[技术 183 页、127 个标题](../../tests/fixtures/l3-1-fix4/desktop/render-tech/pdf-outline.json)，[第三册 6 页、6 个标题](../../tests/fixtures/l3-1-fix4/desktop/render-electronic/pdf-outline.json)，各册大纲差异和域错误均为 0。第三册实际文件名为“响应文件电子版响应文件.docx”，另有“电子版（合一）.docx”，后者与主稿包内部件逐一相同。未在 Microsoft Word 内刷新域，本轮未触发跨文件引用。
- [主稿 12 个原件物理页](../../tests/fixtures/l3-1-fix4/desktop/geometry.json)各一次，另有 180 张模块图。逐图按来源和水印核验字节一致，按分册清单拼接后的图片顺序与主稿相同。[④选用、⑤表格及原件选择](../../tests/fixtures/l3-1-fix4/desktop/compare.json)到合册均未变。
- [8 页已发布知识](../../tests/fixtures/l3-1-fix4/desktop/wiki-check.json)均命中相应任务。“组织/条目归章”进入 9 份首题和 1 份重问题，a05 重问的是 R256。⑤原件一包只答一次。[全程 245 次交卷](../../tests/fixtures/l3-1-fix4/desktop/timing.json)，流程自带重问 9 次，台账 3 次，目录、归章、选材、写作、占位和审查各 1 次。[无放弃、释放或重复提交](../../tests/fixtures/l3-1-fix4/desktop/resume-check.json)，未人工重跑或增加模型调用。
- [截图索引](../../tests/fixtures/l3-1-fix4/desktop/screens.json)和[核验记录](../../tests/fixtures/l3-1-fix4/desktop/desktop-verify.log)均在本地 tests/。[前后清单](../../tests/fixtures/l3-1-fix4/desktop/diff.json)仅新增 e，原有项目 7,504 个文件、资料库 381、真实 wiki 42、eval 21 均无增删或属性、内容变化。未读取或使用禁用目录，未操作权限弹窗，未改产品代码，未暂存或提交 Git。

**第三段到此停止，等待审核。**

## 第三段审核（Claude，2026-12-17）

Claude 复跑了全部测试，13 组都通过。**fix4 的两项修复通过**：⑤ 不过滤直接带入 C12，保存、重开都正常，预览和合册都是第 2、3、7 页；查询截图 7 种对应 7 组，R015、R444、R016 挂多组，⑥⑦ 各 7 条提醒，没有重复判定。fix3 已通过的 H、I、K，以及“详见”、原件章、年份、同页双面、括号都没有回退。

**仍有问题，建议开 L3-1-fix5**：
1. **④ 证明组缺答不重问，判断被静默丢掉（代码）**：p01 把组号写成粗体小标题，下面的判断行不带组号，G01～G08 的 7 条判断全部没保存，页面显示“推荐候选均不适用”。`pick.pick_check` 第 252～253 行特意把证明组排除在重问之外（“证明节缺答在④显示缺口，不触发额外批次”），于是这种格式错误既不重问，也看不出来。重问只在答错时才发生，不增加固定调用，应当把证明组也纳入。不要加“按小标题补组号”这类容错解析。
2. **财报原件被缩小塞进备注格（写作校验与合册）**：V1C14 写作答卷在近年财务状况表的“备注”列（第 35～37 行）写了三条原件占位，模板这几格原来没有粘贴位。合册时表内占位优先，图片被缩到 25.5 毫米，看不清。写作口径本来就禁止往非粘贴格塞占位，程序应在写作校验时拒收“模板原格没有、写作新加”的表内原件占位并重问，而不是合册时再去猜。
3. **审查不知道原件已在别处附入（代码）**：认证证明组 G08 在 ④ 没有选材，但 ⑤ V1C10:O3 已经附了 Q12（信息安全管理体系认证），主稿第 38 页有这张图。R289、R533 仍判“三项均未附”。证明组的审查题应当带上“全书其他位置已附入的同一资料”，让模型据实判断。

**属于模型层，不阻塞**：J 原答又借用了总表行号（O10～O13），校验拦下，四处留空并有提醒，结果正确。
