# F6a · ① 解读页

按本次指令中 F5 已通过的前提执行，保留原审核记录。

## 原“核对重点”栏的去向

删除前核对了 `InterpretPage` 和 `readViews.slice(1, 4)`。旧右栏列出废标、资格、评分三份的条数，说明退回只重做一份、修改意见进入方法论待审，以及确认后自动编排目录和归章、停在 ②。总览左侧保留三份的重点标识和条数，主区放评分一览、资格与废标链接，并增加待澄清。单份重做及意见去向保留在重做对话框中，确认后的去向放在总览。重点提示只放下一版说明。

## 审核入口

2026-12-18，F6a 已完成，等待审核。专用 DSH Web 使用默认端口 3080，项目 `F6a·上海银行·mxt4d9og` 暂停在 ①。建议先看[原型 g1 与实页并排](../../tests/fixtures/f6a/web/00-g1与总览并排.png)、[评分标准](../../tests/fixtures/f6a/web/05-评分标准.png)、[修正标注](../../tests/fixtures/f6a/web/10-修正标注.png)。

- [任务书](F6a-interpret-page.md)和[交互原型](../design/v3-interactive/index.html)中的 g1、overview、scoreBar、scoreView、SCORE、FOCUS、q-para，以及 [UI-V2-GAP](../docs/UI-V2-GAP.md) 第二节第 7 条和第四节为本片依据。重点提示仅显示标题与“重点条款提示将在下一版提供”。
- [InterpretPage](../preview/src/client-main.js) 使用 F2 的 GateBar。默认总览，九份解读计入已看分母。左侧条数沿用各解读数据，项目概况按字段数。评分标准导航显示台账条数，结构化表按原文行去重。保留原文页反向定位、字段编辑、Markdown、已看与撤销、重做提示和手工条目撤销确认。
- [InterpretViews.jsx](../preview/src/InterpretViews.jsx) 负责搜索、总览和结构化评分。[interpret.css](../preview/src/interpret.css) 只作用于本页和它的预览操作条，通过 [preview.css](../preview/src/preview.css) 引入。短分段容易截断名称，因此条内显示分值，条下图例完整列名。颜色全部使用现有变量。[PreviewPanel.tsx](../preview/src/PreviewPanel.tsx) 接收解读页传入的操作条，仅当前标签页有定位单元时显示。复用 SourceDetails 和现有标注、归章操作。② 之前禁止改归章。
- 已重建 [client.js](../bidflow/client.js)。无新增依赖。未调整标注、台账、解读生成流程、wiki 或模型配置。

## 评分表的口径和结果

[scoring.py](../../bid/scoring.py) 单独负责读原文、关联台账与归章，便于独立验证多表、合并格、档位和计分，不把表格解析混入人工复核写操作。[interpret.overview](../../bid/interpret.py) 提供 `score` 和 `basic`。

1. 在 row 中识别评审因素和分值列，读取同一张表后续连续数据行。新表头重新分组，遇到其他表、非数据行或段落结束当前表。评审因素为 · 的行归入上一组，每组只计一次分。无有效数据行返回 `null`。
2. 评分项名称取标题或首句，去掉尾部的分值和说明括号，缺名取因素名。说明列原文和单元编号均保留。项分优先取括号分值，再取档位上界最大值，单项因素可直接取因素分值。多项且缺失分值时留空，不均摊。正则识别“一般的得0（不含）-5分（含）”等区间，输出档名、下界、上界。识别到档位归主观，其余归客观。
3. 类型含评分且全部引用均在表头、数据行之外的条目，按台账顺序返回到 `rules`，保留依据。页面分出价格卡和默认收起的评审规则，两组各自保持台账顺序。原文明写的等式直接展示，扣分条件沿用台账摘要。评分方法、原文总分从评分条目的依据、摘要和原文中识别。表内合计、含明示表外价分的合计和原文总分分别保留，差异并列提示，未由差额反推价格分。
4. “写在”按数据行单元找到引用它的台账编号，再查目录章节的 entries，按全书连续编号列出对应章名。无目录为空。测试中上海银行的体系认证在第 6 章，数据产品在第 16 章。按原型，最高四项取表内评分项，按分值降序、同分按原表顺序，价格公式单列。

| 固定项目 | 解析结果 |
| --- | --- |
| 上海银行 | 综合评分法。**6 个计分因素包括 5 个表内因素和 1 个表外报价因素**。逐行核对了 Word 和 U0508–U0517，原序号为 1、3、4、5、6。企业综合能力 10、数据产品 15、实施服务 15、售后服务 5、服务团队及管理 15，表内合计 60 分。9 项中 3 项客观、6 项主观。数据产品的档位为一般 0–5、尚可 5–10、理想 10–15。 |
| 上海银行表外 | U0496 写明总分 100、商务 40、技术 60。U0503 明示报价得分 30–40 分，取上限 40 后六项合计 100 分。页面同时提示表内 60 和原文 100。23 条评分台账中 12 条引用原表，表外 11 条中 R278–R280 是价格，另外 8 条是评审规则。另用两张表合计 8 分、原文 9 分验证不一致提示。 |
| 嘉兴 | `null`。U0884 为“评分项目 / 分值 / 响应文件页码”，无指定表头。该固定夹具仅有解析及角色产物，没有可展示的台账。 |
| P2浦发 | `null`。U0123 为“评分因素 / 分值 / 分项 / 评估标准”，与指定的“评审因素”不同。客户端已核对按现有逐条表展示 43 条。 |

## 基本概况字段对照

取自 `out/facts.json`，沿用原字段的 value 和 refs，点击值直达首处，位置链接可查看其余依据。保留完整的原值，未用原型短句替换。

| 显示项 | facts 字段 | 上海银行依据示例 |
| --- | --- | --- |
| 采购人 | 采购人 | U0004 |
| 采购方式 | 采购方式 | U0027 |
| 服务期 | 服务期或交付期 | U0525 |
| 递交截止 | 递交截止时间 | U0056 |
| 递交方式和地点 | 递交方式和地点 | U0058 |
| 预算或最高限价 | 预算或最高限价 | U0024 |
| 履约保证金 | 履约保证金 | 两份已有 facts 和当前 FACT_FIELDS 均缺此字段，返回 null，显示“概况未收录”并提供“搜原文 ›”。上海银行检索实测 7 段，首条 U0130。 |

“投标保证金”对应投标阶段，不能用于履约保证金。未修改 16 个字段的生成定义。单测另在临时副本写入同名履约保证金字段，核对值与引用原样返回。

## 搜索和定位

[CLI](../../bid/cli.py) 的 `search-units <项目名> '{"query":"关键词"}' --json` 经 [宿主项目命令](../bidflow/host/projects.js) 和 [searchUnits RPC](../bidflow/index.js) 接入。使用只读锁，缺锁文件时不创建。按原文顺序匹配全部单元，含标为“无”的段落及表格行。查询和原文用 Unicode NFKC 统一宽度并忽略空白，保留原字符下标。每个单元只返回第一次命中，前后最多各 40 个原字符，带单元编号、章节、路径、从 1 开始的位置与当前标注。空查询返回空列表，最多 50 段。输入防抖 250 毫秒，后续输入取消旧请求。

## 指定测试和构建

仅修改本地原文件 [test_interpret.py](../../tests/test_interpret.py)、[client.test.mjs](../bidflow/test/client.test.mjs)、[host.test.mjs](../bidflow/test/host.test.mjs)。下列命令从仓库根目录运行。

```sh
export PYTHONDONTWRITEBYTECODE=1 TMPDIR="$PWD/tests/fixtures/f6a/tmp" PYTHONPATH="$PWD:$PWD/tests"
.venv/bin/python -m unittest discover -s tests -p test_interpret.py -v
npm --prefix plugin/preview run build
node --test --test-name-pattern='插件主页面渲染两套项目夹具副本.*解读' plugin/bidflow/test/client.test.mjs
node --test --test-name-pattern='项目夹具副本读取原文、复核、定向重做和关口放行' plugin/bidflow/test/host.test.mjs
```

```text
Ran 11 tests in 1.763s
OK
已生成插件客户端（13,890,282 字节）。
✔ 插件主页面渲染两套项目夹具副本的进度、原文、解读、目录、项目设置和资料
tests 1    pass 1    fail 0    skipped 0
✔ 项目夹具副本读取原文、复核、定向重做和关口放行，重做只调用假模型
tests 1    pass 1    fail 0    skipped 0
```

完整输出见 [Python](../../tests/fixtures/f6a/python.log)、[构建](../../tests/fixtures/f6a/build.log)、[客户端](../../tests/fixtures/f6a/client.log)、[宿主](../../tests/fixtures/f6a/host.log)。原有定向重做用例使用本地固定回答，无模型请求。首次归章断言误将第二卷首章写成第 11 章，核对第一卷共 15 章后已修正。首次网页核验时，切到待澄清会错误查找评分行，已将该逻辑限定在结构化评分组件内，重新构建并复测通过。

## 专用 Web 验证

核对父子进程、工作目录、DSH_HOME、五个数据路径和监听端口后停止专用进程，从根目录执行 `./tests/dsh-web.command`。最终监听 127.0.0.1:3080，PID 70874。见[进程核验](../../tests/fixtures/f6a/instance.log)。所有网页操作均在同一专用实例的上海银行新副本上，原型仅用于截图。工作区 F0·上海银行尚无解读产物，原始 Word 与上海银行固定夹具 SHA-256 一致，但单元数不同。新副本取工作区原件，配套使用本地夹具的 954 个单元、标注、概况、台账和九份解读，设为暂停在 ①，无目录。修复后在同一新副本重设固定状态复测。[准备记录](../../tests/fixtures/f6a/prepare.log)

| 核验 | 实测和截图 |
| --- | --- |
| 手工新增 | [撤销影响](../../tests/fixtures/f6a/web/01-手工条目撤销影响.png) 明确无需重跑。确认撤销 R498 后卡片消失，台账从 498 恢复为 497 条。[撤销完成](../../tests/fixtures/f6a/web/02-撤销完成.png) |
| 总览和关口 | [实页](../../tests/fixtures/f6a/web/03-总览.png)默认选中总览，9 份解读、3 个重点、7 个概况位置。主按钮可用，保留 ① 未放行。打开[重做对话框](../../tests/fixtures/f6a/web/04-关口重做选项.png)核对 9 个选项后取消。 |
| 评分标准 | [价格与分组](../../tests/fixtures/f6a/web/05-评分标准.png)中的两组分别合并 3 行，写在为空。[评审规则](../../tests/fixtures/f6a/web/06-评审规则.png)默认收起，展开可见 8 条。[原表定位](../../tests/fixtures/f6a/web/07-原表定位.png)高亮第 61 页表头。 |
| 找漏标 | [全半角搜索](../../tests/fixtures/f6a/web/08-全半角搜索.png)命中 U0037。再查招标代理公司人员限制，[U0011 标为无](../../tests/fixtures/f6a/web/09-无段原文定位.png)，右侧第 4 页高亮。通过[标注操作条](../../tests/fixtures/f6a/web/10-修正标注.png)改为待澄清，[搜索与右侧同步更新](../../tests/fixtures/f6a/web/11-修正已保存.png)。[待澄清清单](../../tests/fixtures/f6a/web/12-待澄清清单.png)显示 1 条及填写的说明。[重新打开再查](../../tests/fixtures/f6a/web/13-修正后再搜索.png)仍是待澄清。 |
| 概况 | 进入编辑看到 16 个字段后取消。标为已看后[计数更新为 1 / 9](../../tests/fixtures/f6a/web/14-已看总览.png)。[采购人依据](../../tests/fixtures/f6a/web/15-概况依据.png)定位第 2 页。验证了[履约保证金原文检索](../../tests/fixtures/f6a/web/16-履约保证金原文检索.png)和[Markdown 预览](../../tests/fixtures/f6a/web/17-项目概况Markdown.png)。 |

浏览器日志见[撤销](../../tests/fixtures/f6a/web-undo.log)、[修正](../../tests/fixtures/f6a/web-change.log)、[复查](../../tests/fixtures/f6a/web-search.log)、[已看](../../tests/fixtures/f6a/web-seen.log)、[评分和总览](../../tests/fixtures/f6a/web-main.log)、[基本概况](../../tests/fixtures/f6a/web-facts.log)。

最终执行 `node tests/fixtures/f6a/prepare.mjs check`。[核验结果](../../tests/fixtures/f6a/check.log)确认暂停在 ①，目录等待，台账与原固定夹具一致，标注仅 U0011 变化。工作区原项目、library、eval 和 wiki 哈希不变。未运行总套件或全流程，未调用模型、修改通道或密钥、处理权限弹窗或提交 Git。测试和证据只存本地。
