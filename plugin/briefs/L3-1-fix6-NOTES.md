# L3-1-fix6 第一段记录

2026-12-17。范围见[任务书](L3-1-fix6.md)和[上一轮第三段审核](L3-1-fix5-NOTES.md#第三段审核claude2026-12-17)。本段只做代码修复、历史回放和本地验证。

## 结论

| 项目 | 修复前 | 修复后 |
| --- | --- | --- |
| R1 编号 | f 授权书第 35 行 `[ R431]` 被收下，⑦无提示 | 原答被拒，触发 1 次原有重问。本地 qwen 第二稿通过。用 f 已有四份 Word 复查，共 1 处残留提醒 |
| R2 合同页序 | 同表两处各选 3 和 2、7，合并为 3、2、7 | 取页不变，主稿、商务册、电子合一均为 2、3、7，各一次。技术册无合同 |
| R3 ⑤ 格式 | 无效行与“资料库没有”均显示“未匹配” | f 的 27 处中，9 处格式无效，4 处明确答“资料库没有”。⑤⑥⑦均能查看 9 条原答，⑤仍一次整包、0 次重问 |

[基线回放](../../tests/fixtures/l3-1-fix6/before-test.log) · [代码和本地测试差异](../../tests/fixtures/l3-1-fix6/changes.patch) · [全量回归及目录比对](../../tests/fixtures/l3-1-fix6/summary.log)

## R1　先统计，再校验

### 历史答卷

先复制历史答卷到本地 tests/，按文件计数，包含不同轮次与已保留的重问稿。用[独立扫描](../../tests/fixtures/l3-1-fix6/history.py)枚举正文中成对的半角方括号、全角方括号和方头括号，逐个区分规范标记、含编号的非规范标记和普通内容。改动后再逐份调用正式校验比对。[改前统计](../../tests/fixtures/l3-1-fix6/history.log)与[改后核对](../../tests/fixtures/l3-1-fix6/verified.log)一致。

| 文件 | 项目原答 | 其中规范标记 | 其中普通括号 | 非规范 | 历史专项 | 返工分章稿 | fix5 补测 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 冒烟 e | 24 | 400 | 442 | 0 | 0 | 0 | 6 |
| 冒烟 f | 17 | 348 | 387 | 1 | 0 | 0 | 0 |
| 上海银行 | 58 | 956 | 1,127 | 0 | 8 | 16 | 0 |
| 浦发，含 P2 | 70 | 606 | 676 | 0 | 4 | 2 | 0 |
| 嘉兴 | 74 | 582 | 717 | 0 | 6 | 2 | 0 |
| 邮储包 1 | 0 | 0 | 0 | 0 | 4 | 4 | 7 |
| 邮储包 2 | 0 | 0 | 0 | 0 | 0 | 4 | 8 |
| 撮合包 1 | 0 | 0 | 0 | 0 | 4 | 3 | 6 |
| 撮合包 2 | 0 | 0 | 0 | 0 | 0 | 3 | 6 |
| 合计 | 243 | 2,892 | 3,349 | 1 | 26 | 34 | 33 |

- **项目原答只命中 1 卷 1 处**，即 [f 的 V1C04 第 35 行](../../tests/fixtures/l3-1-fix6/history/项目/f/冒烟·L3-1f/answers/write/V1C04.txt#L35)。[命中清单](../../tests/fixtures/l3-1-fix6/hits.json)记录原文上下文。邮储和撮合四包没有项目级历史写作答卷，右三列单独列示。93 份补充样本没有新增命中。合计 336 份样本、3,705 个规范标记，[5,050 处普通括号内容](../../tests/fixtures/l3-1-fix6/normal.json)未见误拒。
- [另查到 7 份历史稿](../../tests/fixtures/l3-1-fix6/outside-audit.json)在偏离表等位置出现只有裸号、没有对应规范标记的条目，嘉兴 5 份、浦发 2 份。按卷内编号去重后合计 147 个。裸号不计入上述括号格式统计，也不能抵作正文要求的规范标注。不能从这项统计推算所有旧任务的重问次数。

### 改动和回放

- 原写作校验直接从正文取 `R\d{3,}`，忽略了标记边界。[written.py 5–9、18–21](../../bid/written.py#L5) 分开写作验收和原有排版清理。[build.py 473、509–537](../../bid/build.py#L509) 首题说明逐个标注，只认 `[R123]` 形式，用规范标记计算覆盖。空格、全角、同一括号内并列等错误带行号和原标记进入既有整章重问。[逐章重写](../../bid/written_pages.py#L848)也按同一规则校验。未放宽清理，未增加固定题数或重问上限。
- [f 首答回放](../../tests/fixtures/l3-1-fix6/retry.log)进入 [V1C04-r2](../../tests/fixtures/l3-1-fix6/projects/retry/tasks/write/V1C04-r2.md)，仅向 `127.0.0.1:8000` 的本地 qwen 发出这 1 次条件重问。[第二稿第 33 行](../../tests/fixtures/l3-1-fix6/V1C04-r2.txt#L33)写成 `[R431]` 并通过，[用时约 8.5 秒](../../tests/fixtures/l3-1-fix6/V1C04-r2-usage.json)。另将坏答连交三次，第三稿仍保留，[Word 段落原文](../../tests/fixtures/l3-1-fix6/limit.docx)未丢失，⑦[提醒 1 处](../../tests/fixtures/l3-1-fix6/limit.json)。用第二稿生成的[单章 Word](../../tests/fixtures/l3-1-fix6/corrected.docx)为 [0 处](../../tests/fixtures/l3-1-fix6/corrected.json)。
- [delivery.py 353–397、424](../../bid/delivery.py#L353) 在⑦读取已经生成的主稿及清单内 Word，确认前看草稿，确认后看终稿。按章标题层级和目录顺序定位，合并同一段的文字片段，含表格、页眉和页脚。按章内相对段序和编号归并同一处，保留每份文件的实际段号。共享页眉页脚单列部件及段号。只提示，不改文件，不扫描批注与域指令。
- f 停在⑦，已有文件是草稿。原四份 Word 的[唯一提醒](../../tests/fixtures/l3-1-fix6/residuals.json)为 V1C04 的 R431，主稿第 136 段、商务册第 135 段、电子合一第 136 段。技术册第 1,582 段和主稿第 2,578 段的设备型号 `R730XD` 不属于独立编号。按 ASCII 字母和数字边界检查，允许编号紧邻中文。[合成终稿](../../tests/fixtures/l3-1-fix6/parts.json)验证跨文字片段 R1007、表内 U0123 与 V2C05、页眉 R222、页脚 V12C100，四段均报对。

## R2　同一合同的合并页序

- [assemble.py 155–163](../../bid/assemble.py#L155) 按表和业绩收集各位置的选择，之前在此按出现顺序累加，后续仅去重。[references.py 10–23、92](../../bid/references.py#L10) 在增量页归入首放处后，按实际文件和页号去重。对同一合同取库内识别清单的文件次序，再按文件内页号排序，发票按原清单排在合同后。未改锚点、选择、原件归属、证件正反面次序。⑤改选对话框的[页序说明](../../plugin/preview/src/OriginalPositions.jsx#L38)已同步。
- [固定数据合册](../../tests/fixtures/l3-1-fix6/pack.py)仅在 f 副本上执行，校验章稿、目录、④选用、⑤表格与原件记录均与 f 相同。按各次水印时间重新生成库页并逐图比对字节摘要。[新旧页序](../../tests/fixtures/l3-1-fix6/pages.json)核实主稿和电子合一第 554 段、商务册第 553 段均由 3、2、7 变为 2、3、7。
- [多文件专项](../../tests/fixtures/l3-1-fix6/test_fix6.py#L112)覆盖识别顺序与文件名字典序相反、重复页、跨位置增量页、多张发票和证件反面先放。另在[对照副本](../../tests/fixtures/l3-1-fix6/invoice.py)只将 O4 改为随附发票，O5 仍取第 2、7 页。[章节稿](../../tests/fixtures/l3-1-fix6/invoice.docx)第 115 段按[第 2、3、7 页、发票第 1 页](../../tests/fixtures/l3-1-fix6/invoice.json)排列。

## R3　⑤ 不重问，保留无效原答

- [placement.py 14–15、162–209](../../bid/placement.py#L162) 按题中明确的位置编号收集原行。重复、栏数错误、闭集外值、非法编号或页号写法均记录“答卷格式无效”，不保留半条可用选择。重复行一并保留。未给可归属位置号的行不猜归属。[落盘和绑定 420–445、463–469、526–532、565](../../bid/placement.py#L420) 区分明答“资料库没有”、明答“不需要原件”、已交卷但漏答“未作答”。未生成当前版本匹配记录或记录已失效时仍显示“未匹配”。同页双面等核对提示继续单列。
- [⑤前端](../../plugin/preview/src/OriginalPositions.jsx#L107)、[⑥⑦及审查表 80–83、141–143、472–474](../../bid/delivery.py#L140)、[提醒组件](../../plugin/preview/src/DeliveryPages.jsx#L121)显示“答卷格式无效，请人工选择”和模型原答。手工选用后按手选结果执行，恢复建议时重新显示原错误。已用现有构建工具[重建 client.js](../../tests/fixtures/l3-1-fix6/build.log)。
- f 的[原答第 21、26、27 行](../../tests/fixtures/l3-1-fix6/projects/f/answers/holes/originals.txt#L21)分别为 `Q10:Q10`、`F04:F04`、`F04:F04`。V1C09 的 O9–O11、O13–O15 另有 6 处误借人员行号。共 [9 处无效](../../tests/fixtures/l3-1-fix6/positions.json)，均未自动取件。O2、O3 等 4 处明答无资料。⑥⑦各 28 条原件提醒，均含上述 9 条原答。保留⑤一次整包、不重问，未替模型补选 F04。
- [实际页面组件渲染测试](../../tests/fixtures/l3-1-fix6/render.mjs)核对了[⑤](../../tests/fixtures/l3-1-fix6/five.html)、[⑥](../../tests/fixtures/l3-1-fix6/six.html)、[⑦](../../tests/fixtures/l3-1-fix6/seven.html)三处问题行的逐字显示、无效原答条数及仅⑦出现的编号提醒。[四种状态](../../tests/fixtures/l3-1-fix6/states.html)及[渲染结果](../../tests/fixtures/l3-1-fix6/render.log)均通过。

## 回归与边界

- [本地专项 test_fix6.py](../../tests/fixtures/l3-1-fix6/test_fix6.py) 已接入[总入口第 26 行](../../tests/fixtures/l3-1-fix3/suites.sh#L26)。执行 `bash tests/fixtures/l3-1-fix3/suites.sh fix6`，[15 组全部退出 0](../../tests/fixtures/l3-1-fix3/fix6.results)，共 330 项通过，含 [fix6 专项 10 项](../../tests/fixtures/l3-1-fix3/fix6-fix6.log)。
- 旧测试中“拒收就返回空字典”“漏答和无效都显示未匹配”等断言已随字段定义更新。首轮全量仍有一条[人员答卷旧断言失败](../../tests/fixtures/l3-1-fix3/fix6-first-rework.log#L12)，改为逐项断言无效状态、空选用和原答，未删用例。该组[单跑 9 项](../../tests/fixtures/l3-1-fix6/rework.log)再全量复跑均通过。具体修改在本地 [test_placement.py](../../tests/fixtures/l3-1/test_placement.py#L93)、[test_fix2.py](../../tests/fixtures/l3-1-fix2/test_fix2.py#L133)、[test_rework.py](../../tests/fixtures/l3-1-fix2/rework/test_rework.py#L115)、[test_fix3.py](../../tests/fixtures/l3-1-fix3/test_fix3.py#L39)。
- **代价和未解决项。** 写作答错格式会消耗原有重问额度，达到上限仍可能有残留。⑦逐份读取 Word 增加本地检查耗时，只提醒，不自动删除，也不阻止确认。与内部编号完全同形的独立业务代号仍可能触发提醒，需要人工核对。⑤不重问，无效原答仍需人工选择。旧的已保存记录不做迁移，f 原项目保留原状。本片没有处理 Q14 覆盖判断、R478 漏认、R139/R372 归章审查问题或 B1。
- [运行前](../../tests/fixtures/l3-1-fix6/before.log)与[运行后](../../tests/fixtures/l3-1-fix6/after.log)的文件摘要和属性一致，既有项目 8,554 文件，library 381、真实 wiki 42、eval 21。未新增依赖，未增加每包固定模型调用。测试和证据仅在本地 tests/，未暂存或提交 Git。

**第一段到此停止，等待审核。第二段桌面复验尚未开始，未重启 DSH，未新建冒烟·L3-1g。**

## 第一段审核（Claude，2026-12-17）

**结论：通过，可以做第二段桌面复验。** Claude 复跑了全部 15 组，均通过。

- **R1**：`STRICT_TAG` 只认 `[R123]`。`tag_errors` 只找出方括号里带编号、但格式不规范的写法，按原有重问处理；覆盖率也只按严格标记计算。在 336 份历史答卷里只命中 f 的那一处，5,050 处普通括号没有误伤。⑦ 的终稿残留检查只提醒、不改文件，按字母数字边界匹配，设备型号 R730XD 不会被当成编号。
  - 旧稿偏离表里有 147 个只写编号、不带方括号的条目（`| R036 | …；原文：`），是早期预填格式。Claude 核对过，当前代码已经不再生成这种格式，e、f 的写作稿也没有，所以收紧覆盖率计算不会带来额外的重问。`assemble.py:177–178` 里对应的清理规则现在没有来源，可以在后续清理时删掉。
- **R2**：同一份合同按资料识别的文件顺序和页码排序，发票放在最后。f 的副本重新合册后为 2、3、7。
- **R3**：⑤ 仍然不重问；答卷格式无效的位置单独显示，并附上原答。⑤⑥⑦ 能区分“资料库没有”“不需要原件”“未作答”“未匹配”。前端已重建。

## 第二段（桌面复验）

2026-12-17，重启 DSH，新建 **冒烟·L3-1g**。20:54:27 创建，21:22:23 [合册完成](../../tests/fixtures/l3-1-fix6/desktop/20-assembled.jpg)，[停在⑦待确认](../../tests/fixtures/l3-1-fix6/desktop/30-pending.jpg)，未确认终稿。**R1、R2 实件通过。R3 本轮没有自然出现格式无效，另用本地副本验证了分开显示。** fix5 各项机制未见回退。与 f 相比，团队少附甲一身份证一张，正反面两处均提示人工确认。下文页码指主草稿渲染页，C12 另按资料库连续页号核对。

### 运行条件与产物

- [设置](../../tests/fixtures/l3-1-fix6/desktop/01-config.jpg)与 f 相同。源文件从 f 复制至本地 tests 后导入，[三份 SHA-256 一致](../../tests/fixtures/l3-1-fix6/desktop/source.sha256)，[1,073 个解析单元](../../tests/fixtures/l3-1-fix6/desktop/template-boxes.json)逐项文本无差异。投标人冒烟甲科技有限公司（模拟），[授权代表](../../tests/fixtures/l3-1-fix6/desktop/04-representative.jpg)冒烟甲代表（模拟），投标日期留空。[主体、代表及版本、数据集和④⑤⑦关口](../../tests/fixtures/l3-1-fix6/desktop/same-settings.json)相同。未手改④选材或⑤原件。设置时桌面连接中断一次，重连核实尚未建项后重新填表，只创建了一个 g。
- [DSH 进程 57231 → 35091](../../tests/fixtures/l3-1-fix6/desktop/route.log)，只用本地 [Qwen Low](../../tests/fixtures/l3-1-fix6/desktop/02-running.jpg)，地址 `127.0.0.1:8000`。[222 次交卷](../../tests/fixtures/l3-1-fix6/desktop/timing.json)，包括④ 2 次、写作 17 次、初审 21 次，V2C02 自动改写、复审各 1 次。[3 次重问](../../tests/fixtures/l3-1-fix6/desktop/resume-check.json)为台账 c31-l2、c31-l1 和普通占位 V2C01，无放弃、释放或重复交卷。⑤原件整包仅 1 次，0 次重问。[8 份知识页](../../tests/fixtures/l3-1-fix6/desktop/wiki-check.json)加载一致。
- [g 的台账与目录](../../tests/fixtures/l3-1-fix6/desktop/final.log)为 574 条、3 册 18 章，商务 11 章、技术 3 章、其他 4 章。f 为 573 条、2 册 18 章。g 多一本其他册，因此检查了 **5 份 Word**，包括[主草稿](../../projects/冒烟·L3-1g/out/docx/响应文件草稿.docx)、[商务、技术、其他三册及电子版（合一）](../../projects/冒烟·L3-1g/out/docx/草稿/)。[⑦文件列表](../../tests/fixtures/l3-1-fix6/desktop/29b-seven-files.jpg)另有递交清单。

### fix6 逐项核对

| 项目 | 结果与证据 |
| --- | --- |
| R1 终稿内部编号 | [写作 17 份原答](../../tests/fixtures/l3-1-fix6/desktop/write-audit.json)共 528 个严格标记，格式错误 0，标记外独立 R 号 0。授权书[第 33 行](../../projects/冒烟·L3-1g/answers/write/V1C04.txt#L33)为 `[R439]`，[主稿第 12 页](../../tests/fixtures/l3-1-fix6/desktop/render-main/page-12.png)已清理。[独立解包检查](../../tests/fixtures/l3-1-fix6/desktop/word_numbers.py)逐段拼接正文、表内及页眉页脚文字，本轮均有页脚、无页眉部件。[五份结果](../../tests/fixtures/l3-1-fix6/desktop/numbers.json)的 `R\d{3,}`、`U\d{4}`、`V\d+C\d+` 均为 0，[⑦对应提醒](../../tests/fixtures/l3-1-fix6/desktop/internal-warnings.json)为 0。设备型号 R730XD 是完整型号。相同检查可在 [f 的副本](../../tests/fixtures/l3-1-fix6/desktop/numbers-positive-f.json)检出主稿第 136 段 R431。 |
| R2 C12 合同顺序 | [一览表](../../tests/fixtures/l3-1-fix6/desktop/render-main/page-47.png)后的[两处原件](../../projects/冒烟·L3-1g/answers/write/V1C10.txt#L36)由 [O4、O5](../../projects/冒烟·L3-1g/answers/holes/originals.txt#L24)分别取 2、3 和 7。1.10.3 只建一个标题，第 823 段依次为[双方全称与日期 2](../../tests/fixtures/l3-1-fix6/desktop/render-main/page-49.png)、[合同内容 3](../../tests/fixtures/l3-1-fix6/desktop/render-main/page-50.png)、[签章位置 7](../../tests/fixtures/l3-1-fix6/desktop/render-main/page-51.png)。[主稿、商务册和电子版](../../tests/fixtures/l3-1-fix6/desktop/desktop-audit.json)均为 **2、3、7**，各一次，无额外合同页或发票，技术册、其他册无合同。g 本次合并前已是升序。逆序输入由第一段 [f 固定回放](../../tests/fixtures/l3-1-fix6/desktop/../pages.json)覆盖。 |
| R3 真实桌面 | [⑤原件 30 处](../../tests/fixtures/l3-1-fix6/desktop/check5-final.log)，已确认 10、资料库没有 10、同页待确认 4、核对表内业绩 4、核对人员 2，**格式无效 0**。[原答](../../projects/冒烟·L3-1g/answers/holes/originals.txt#L21)中 O1、O9 分别为 `Q10:1`、`F04:1`，O10 明答“资料库没有”。[⑤](../../tests/fixtures/l3-1-fix6/desktop/18b-finance.jpg)、[⑥](../../tests/fixtures/l3-1-fix6/desktop/25-six-finance.jpg)、[⑦](../../tests/fixtures/l3-1-fix6/desktop/29-seven-finance.jpg)保持该缺项。桌面本轮无法直接观察两种状态同屏。 |
| R3 仅本地副本对照 | [复制 g 的测试](../../tests/fixtures/l3-1-fix6/desktop/format_case.py)只将 O1、O9 页码字段改为 f 出现过的 `Q10:Q10`、`F04:F04`，无模型调用，未改桌面项目。[实际前端组件渲染](../../tests/fixtures/l3-1-fix6/desktop/format_render.mjs)的[⑤](../../tests/fixtures/l3-1-fix6/desktop/control/five.html)、[⑥](../../tests/fixtures/l3-1-fix6/desktop/control/six.html)、[⑦](../../tests/fixtures/l3-1-fix6/desktop/control/seven.html)均显示 2 条“答卷格式无效，请人工选择”，两行原答逐字各出现一次，另有 10 条“资料库没有”。[计数与断言](../../tests/fixtures/l3-1-fix6/desktop/format.log)通过。 |

### fix5 已过项回查

- **④ 判断与汇总项。** [G01–G08](../../projects/冒烟·L3-1g/answers/pick/p01.txt#L56)八个证明组均[保存判断](../../tests/fixtures/l3-1-fix6/desktop/pick-audit.json)，未作答 0。[G03](../../tests/fixtures/l3-1-fix6/desktop/06-cert.jpg)选 Q12，排除过期 Q15，列明缺质量管理、信息技术服务管理两证。V1C06 的 R147、R396、R096、R099、R146 另存[“本组无需原件”和理由](../../tests/fixtures/l3-1-fix6/desktop/08-exempt.jpg)，⑥⑦均无该汇总组的原件提醒。
- **七组查询与提醒。** G01、G02 为投标人和法人，G04–G06 为三项信用查询，G07、G08 为经营异常、严重违法失信。[10 个不同台账号](../../tests/fixtures/l3-1-fix6/desktop/query.log)各审一次，R467 同挂两组。此次[原答](../../projects/冒烟·L3-1g/answers/pick/p01.txt#L61)明确通用 Q14 无专项和时段，未选用，10 条均待提供。[⑥](../../tests/fixtures/l3-1-fix6/desktop/23-six-seven-groups.jpg)与[⑦](../../tests/fixtures/l3-1-fix6/desktop/27-seven-query.jpg)各 7 条查询提醒。两页各 29 条原件提醒，④ 8 条、⑤ 21 条，[按位置、标题、提示逐条核对](../../tests/fixtures/l3-1-fix6/desktop/warning-ui.json)无差异。
- **⑤ 不过滤与带入。** [打开](../../tests/fixtures/l3-1-fix6/desktop/10-empty.jpg)后搜索为空、选“全部”。[负责人甲一、首个拟投入人员甲二、负责人简历甲一](../../tests/fixtures/l3-1-fix6/desktop/11-people.jpg)，[一览表首行选 C12](../../tests/fixtures/l3-1-fix6/desktop/12-C12.jpg)。[带入](../../tests/fixtures/l3-1-fix6/desktop/13-filled.jpg)、[预览](../../tests/fixtures/l3-1-fix6/desktop/14-preview.jpg)、[保存](../../tests/fixtures/l3-1-fix6/desktop/15-saved.jpg)、退回进度后[重开预览](../../tests/fixtures/l3-1-fix6/desktop/17-reopened-preview.jpg)无白屏，仍显示 2、3 和 7。保存前关闭资料库写回。[界面记录](../../tests/fixtures/l3-1-fix6/desktop/ui-check.json)及[九格逐项对照](../../tests/fixtures/l3-1-fix6/desktop/row-comparison.json)确认表、行、列、值、来源和主体与 f 一致。[保存至合册](../../tests/fixtures/l3-1-fix6/desktop/compare.json)表格及④⑤选用未变。g 将 f 的“数据对接人员”写成通用“拟投入项目人员”，一览表只生成一行。
- **⑥ 双向核对实件。** [证明章题面](../../projects/冒烟·L3-1g/tasks/review/V1C06.md#L83)列出⑤法人证件、Q10、Q12、C12、F04 等。[R023](../../projects/冒烟·L3-1g/answers/review/V1C06.txt#L7)区分已附法人身份证和缺查询截图，[R301](../../projects/冒烟·L3-1g/answers/review/V1C06.txt#L15)写明 Q12 第 1、2 页已附、另两证缺失。反向[基本资料章题面](../../projects/冒烟·L3-1g/tasks/review/V1C10.md#L243)列出④ G03 的 Q12，[R169](../../projects/冒烟·L3-1g/answers/review/V1C10.txt#L33)承认营业执照和 ISO27001 已附，仍缺年检证明。g 的 Q12 两侧均选中，未自然重现只在一侧有件的情况。
- **财务表、年份与缺年提醒。** [第 109–122 行](../../projects/冒烟·L3-1g/answers/write/V1C10.txt#L109)财务原件均在表外，[第 55 页](../../tests/fixtures/l3-1-fix6/desktop/render-main/page-55.png)九个备注格只保留“【备注】”，表内无图。未触发新增表内原件拒收。[第 56 页](../../tests/fixtures/l3-1-fix6/desktop/render-main/page-56.png)完整标题“1.10.4 2025 年财务审计报告”下仅一张 F04，宽 150 毫米。⑤⑥⑦分别提示“2025年度仅选1页，请核对报表是否齐全”和 2023、2024 两年“资料库没有”。[R059](../../projects/冒烟·L3-1g/answers/review/V1C10.txt#L29)、[R298](../../projects/冒烟·L3-1g/answers/review/V1C10.txt#L38)、R509、R511 均待提供。表头年度、金额、备注仍带成对占位括号。
- **团队、简历与同页双面。** [法人反面 2、正面 1](../../tests/fixtures/l3-1-fix6/desktop/render-main/page-11.png)分别入格。授权代表仍留两格。与 [f 一处合写正反面](../../projects/冒烟·L3-1f/answers/write/V1C09.txt#L17)不同，g [拆成两处](../../projects/冒烟·L3-1g/answers/write/V1C09.txt#L15)，甲一两处指向同一张第 1 页。[⑤](../../tests/fixtures/l3-1-fix6/desktop/18-identity.jpg)、[⑥](../../tests/fixtures/l3-1-fix6/desktop/24-six-identity.jpg)、[⑦](../../tests/fixtures/l3-1-fix6/desktop/28-seven-identity.jpg)对代表和甲一共四处提醒人工确认，不裁切、不贴图，保留原文。故团队从三图减至两图。组成表多一级标题，类别四级、人名五级，仍先按类别再按人分节。[甲一职业资格](../../tests/fixtures/l3-1-fix6/desktop/render-main/page-38.png)、[甲二身份证](../../tests/fixtures/l3-1-fix6/desktop/render-main/page-39.png)各一次，无空人名节或社保节。[R481](../../projects/冒烟·L3-1g/answers/review/V1C09.txt#L35)认出两件。[简历 O7–O13](../../projects/冒烟·L3-1g/answers/holes/originals.txt#L13)无误借人员行号，未绑定业绩或无资料的占位均保留。
- **原件章、“详见”与括号。** [1.6 原件章](../../tests/fixtures/l3-1-fix6/desktop/render-main/page-16.png)第 173–176 段只有标题和引用，无空查询节、缺件说明或内部文字。Q10 一页、[Q12 两页](../../tests/fixtures/l3-1-fix6/desktop/render-main/page-46.png)各放一次。主稿第 16、57 页指向 1.10.2，第 154 页指向 1.8.1。商务册两处指向 10.2，[技术册第 94 页](../../tests/fixtures/l3-1-fix6/desktop/render-part3/page-94.png)指向[商务册 8.1](../../tests/fixtures/l3-1-fix6/desktop/render-part2/page-18.png)。主稿、商务、技术、其他册分别渲染 250、62、166、26 页，[目录 190、37、131、19 项](../../tests/fixtures/l3-1-fix6/desktop/books.log)均一致，[引用无错号](../../tests/fixtures/l3-1-fix6/desktop/headings.json)。[五份 Word 核对](../../tests/fixtures/l3-1-fix6/desktop/verification.json)无孤立或图后多余“】”、未配平“【”。主稿 20 处未插图占位均保留，11 张原件图的[位置、宽度](../../tests/fixtures/l3-1-fix6/desktop/geometry.json)及加同一水印后的图像字节已核对，分册拼接顺序与主稿、电子版相同。

### 仍需区分的结果及边界

[⑥共 343 条](../../tests/fixtures/l3-1-fix6/desktop/21-six.jpg)，满足 195、待投标人提供 111、线下办理 35、不满足 2。两条不满足为 [R089 代理费标准](../../projects/冒烟·L3-1g/answers/review/V3C03.txt#L9)和 [R275 报价表目录](../../projects/冒烟·L3-1g/answers/review/fb3.txt#L12)。C12 [标题仍单占第 48 页](../../tests/fixtures/l3-1-fix6/desktop/render-main/page-48.png)。[R303、R501](../../projects/冒烟·L3-1g/answers/review/V1C10.txt#L42)认出已附 2、3、7，一览表页码、签章及关键内容标注仍须核对，另一个情况表也留有占位。R302 只笼统写“合同关键页待补”，未区分两表。上述差异仅记录，未处理 B1 或已移交的写作与审查一致性问题。

[35 张桌面截图索引](../../tests/fixtures/l3-1-fix6/desktop/screens.json)、[复核脚本](../../tests/fixtures/l3-1-fix6/desktop/verify.py)及[结果](../../tests/fixtures/l3-1-fix6/desktop/verify.log)只存本地 tests/。[前后清单](../../tests/fixtures/l3-1-fix6/desktop/diff.json)确认已有项目 8,554 个文件不变，项目区只新增 g。library 381、真实 wiki 42、eval 21 个文件均无变化。[第一段涉及的 10 个程序及前端文件摘要](../../tests/fixtures/l3-1-fix6/desktop/source-code-after.log)一致。本段未修改产品代码，未新增依赖或固定模型调用，未操作权限弹窗，未暂存或提交 Git。

**第二段到此停止，⑦未确认，等待审核。**

## 第二段审核（Claude，2026-12-17）

**结论：通过。L3-1 收尾。** Claude 复跑了全部 15 组，均通过。R1：写作答卷 528 个标记全部规范，正文、表格、页眉页脚里都没有内部编号。R2：C12 的页序为 2、3、7。R3：用副本验证，格式无效与“资料库没有”分开显示。fix5 及以前各项都没有回退。

Claude 解包抽查时，在 **Word 批注** 里发现 2 处内部编号：主稿和“其他响应文件”的审查批注写着“……章节（R275）”“……金额表述（R089）”。fix6 的检查按设计不扫描批注，所以 ⑦ 没有提醒。批注本来就是给投标人处理的工作提示，递交前要删，危害不大，但用户看不懂编号。这条移交给一致性切片：批注改为引用要求原文或章节名，不写台账号。
