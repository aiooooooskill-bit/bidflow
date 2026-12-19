# F8 · 成品与逐段批注

按用户给出的 F7 已审核通过前提执行。依据 [F8 任务书](F8-document-page.md)、[交互原型](../design/v3-interactive/index.html) 的 doc、docAi、docBad 和 [UI-V2-GAP 第四节](../docs/UI-V2-GAP.md)。

## 删除前的入口清单

删除前已在仓库根目录执行 `grep -n 'annotate\|批注' plugin/bidflow/test/*.mjs`，见[完整命中](../../tests/fixtures/f8/test-grep.log)。另对 preview/src、bidflow 入口、host、测试及 bid 的源码做不区分大小写的 grep，包含分册标签及动态跳转，见[逐行清单](../../tests/fixtures/f8/before.log)。以下为修改前行号。

| 文件与原行号 | 原用途及处理 |
| --- | --- |
| preview/src/client-main.js 21、36、956、1824、2214、2301 | 删除批注组件导入、标签文字、页面注册、导出及批注和分册标签。保留原文、成品、分册页注册。 |
| preview/src/WrittenPages.js 1108、1129、1132、1167–1168、1171、1192、1196、1204、1206、1221、1232、1311、1327、1350 | 两套正文分支、逐章批注按钮、旧页、跨章跳转合为成品。 |
| preview/src/written.css 1、135–136、142–146、181 | 移除批注外壳、工具栏和双栏纸面规则。 |
| bidflow/index.js 192–193 | 去掉旧 RPC 分支，成品读接口带来源。bidflow/client.js 为构建产物，原 grep 有 2 处 AnnotatePage、18 处 annotate。 |
| preview/src/WrittenPages.js 32、502、589、857 | ④ 两处“去成品看”原先只传章。增加报价、页码或证明材料类型，打开对应待补问题。 |
| preview/src/DeliveryPages.jsx 124–125、461，bid/pick.py 436 | ⑥ 查看位置按 stage 分发。正文主体名称提醒需定位章节及命中段。其他材料和补件仍在原关口处理。保留⑥“分册与份数 · 调整 ›”。 |
| preview/src/client-main.js 1078、1101–1104 | 进度页成稿链接原先有 Word 时直接预览，改进成品定位问题。 |
| preview/src/WikiPage.js 192–197、214，bid/wiki_review.py 22–23 | “看它用在哪”动态使用步骤元数据。检查步骤指向成品问题，合册步骤指向⑥。 |
| bidflow/test/client.test.mjs 1252、1381–1383、1390、1401–1404、1407、1409，host.test.mjs 1329 | 旧组件和旧 RPC 断言改为成品。client 第 140 行是色值测试的历史设计文件名。其他“批注”命中指留空处置及 Word 批注，不是标签。 |
| bid/assemble.py 383、401、589、626，bid/growth.py 27，bid/written_pages.py 730、740、755、790、846、896、921 | Word 空白批注函数、成长统计及人工操作记录类型，不参与导航，保留。 |

## 功能对照与边界

2026-12-19 完成，等待审核。可在专用 DSH Web 的 **F8·成品批注·3981473** 进入成品页核对。[原型与实页并排](../../tests/fixtures/f8/web/28-原型与实页并排.png) · [只看问题](../../tests/fixtures/f8/web/01-只看问题与三类批注.png) · [本章全文](../../tests/fixtures/f8/web/07-本章全文.png) · [⑥ 定位结果](../../tests/fixtures/f8/web/17-终稿到审查问题.png)

| 原功能 | 合并后的成品页 |
| --- | --- |
| document 的卷章树，annotate 的章节选择器 | [Contents](../preview/src/WrittenPages.js#L1076) 按卷展开全部章，顶部显示卷章总数。每章取 issues 显示 N 处，保留原件、已核对与当前章标识。多卷的导航和标题使用 Word 的卷号.章号，上海银行第二卷首章为 2.1。 |
| document 全文和 annotate 问题视图 | [DocumentPage](../preview/src/WrittenPages.js#L1307) 默认按当前章有无问题选择范围。无问题默认全文并写“本章没有问题段落。”用户手动选择后跨章保留。仅问题视图显示段号。沿用编号重复时带出前一段的上下文规则，连续无问题段可以逐组展开和收起。 |
| annotate 的检查、审查、待补 | [按段分组](../preview/src/WrittenPages.js#L1164) 同时处理一段多条和一条跨段。两种模式均有暖色小字批注，分程序检查、AI 检查、审查、待补。没有精确段号的审查意见列在章末，原件章也能查看。跨段问题在每个命中段下显示一次，在导航和前后条中只计一条。 |
| 原右栏 IssueCard、上一条、下一条、填入后前移 | [批注行](../preview/src/WrittenPages.js#L1244) 可开合 [IssueCard](../preview/src/WrittenPages.js#L1028)。保留顺延编号、按原样、就这样、改写、审查编号及理由、主体资料提示、表格及普通字段填入、先留空和 Word 专填限制。跨章跳过零问题章，向前定位上一章末条，向后定位下一章首条。 |
| 逐段检查与重写 | [工具条](../preview/src/WrittenPages.js#L1260) 保留检查的开始、继续、重试、进行中和已完成。保留重写进行中、失败、继续及撤销。重写对话框说明版本保留、可撤销、意见进入方法论待审。 |
| document 改句、重写、原文对照、差样本 | [Line](../preview/src/WrittenPages.js#L1101) 点击一句才显示操作，重复点收起。改句发 editDocument 的段号和句序。按意见重写发 chapterRewrite 的单段范围，检查卡改写另带原问题。对照显示台账条目、摘录、位置和原文预览。句下 ⋯ 的差样本发送精确句序和意见，保留正文。 |
| document 整章编辑、核对、预览和下载 | 工具条 ⋯ 包含编辑本章、整章重写、标为已核对或撤销、分册与份数、合册下载。整章编辑切到全文。保留报价表保护、表格显示、已填和待补标记、失效提示。侧栏预览 Word 定位本章，有待补时才显示去补填。 |
| 页面样式 | [written.css](../preview/src/written.css#L87) 仅调整成品和批注。共用按钮、卡片、菜单和配色变量，纸面 28 × 34 px 内边距，Songti SC / SimSun，14 px、行高 1.85，居中章标题 17 px。窄屏改为目录在上。 |
| 项目入口 | [项目标签](../preview/src/client-main.js#L942) 只剩进度、原文、①–⑥、成品。[进度页](../preview/src/client-main.js#L1101) 和[知识库](../preview/src/WikiPage.js#L191) 的检查步骤打开全书首条问题。[④](../preview/src/WrittenPages.js#L586) 按章和占位类别定位。[⑥](../preview/src/DeliveryPages.jsx#L124) 展示命中名称所在段、提醒原文和该段首条问题。③ 选材、④ 原件、⑤ 补件的专属定位保留。分册入口仅有⑥ 调整和成品 ⋯。 |

**字段与路由**　[bid/pick.py](../../bid/pick.py#L436) 仅在主体名称提醒增加 focus 字段。原数据把其他主体名称放在提示句中，无法从结构化字段知道该在章内找哪一段。正文项传命中名称，选材项为空。前端在该章找到首个含该名称的段落，即使该段没有独立批注也会显露并定位，不把提醒另计为问题。未改 document_page、问题来源、计数或写入逻辑。

[插件宿主](../bidflow/index.js#L192) 只保留带来源的 document 查询。旧 annotate 请求返回 unknown-method，客户端没有旧路由和重定向。按仅在缺字段时补字段的限制，未改 bid/wiki_review.py 中的步骤元数据。前端按 check 和 assemble 步骤直接选成品与⑥，忽略这两项的旧目的地。统计及人工样本中的 annotate 仍是业务记录类型。[删除后检索](../../tests/fixtures/f8/after.log)

## 定向验证

仓库根目录执行，测试直接修改本地原用例。宿主和 Python 仅使用已有固定回答。未跑 suites.sh、全流程或真实模型，未更改通道和密钥，未操作权限弹窗，未新增依赖或提交 Git。

```sh
export TMPDIR="$PWD/tests/fixtures/f8/tmp" PYTHONDONTWRITEBYTECODE=1
npm --prefix plugin/preview run build
node --test --test-name-pattern='④补填、成品及逐章批注静态渲染使用上海银行夹具' plugin/bidflow/test/client.test.mjs
node --test --test-name-pattern='④、成品与批注 RPC 在上海银行副本上独立调度、保存和撤销' plugin/bidflow/test/host.test.mjs
.venv/bin/python -m unittest discover -s tests -p test_written.py -v
```

| 最终输出 | 核对点 |
| --- | --- |
| [已生成插件客户端，13,889,258 字节](../../tests/fixtures/f8/build.log) | [client.js](../bidflow/client.js) 已重建。 |
| [客户端 1 通过，0 失败，2747.69 ms](../../tests/fixtures/f8/client.log) | 上海银行 2 卷 18 章，默认范围、切换、折叠、三类批注、程序和 AI 操作、表格保存参数、无段号审查、跨章、菜单、四项句操作、检查和重写状态、九个标签、④⑥与进度及知识库链接。 |
| [宿主 1 通过，0 失败，10721.42 ms](../../tests/fixtures/f8/host.log) | document 同时带原文、问题和计数。拒绝旧接口，验证 17 章独立检查、保存、单段重写、撤销、预览及核对。 |
| [Python 8 通过，11.089 s，OK](../../tests/fixtures/f8/written.log) | 因补充提醒字段运行指定文件。实际的提醒字段和定位另在网页核对。 |

## 网页核对

[进程记录](../../tests/fixtures/f8/instance.log) 与[核实脚本](../../tests/fixtures/f8/instance.command)。原实例与 F7 记录一致。每次先确认 npm 父进程、DSH 命令、工作目录、DSH_HOME 及五个数据目录，仅停止核实后的监听进程。确认退出和端口释放后，从仓库根目录执行 `./tests/dsh-web.command`，仅使用 127.0.0.1:3080。PID 27548 → 37806 → 39485 → 41513。末次调整卷章编号后再重启并复核。

[准备脚本](../../tests/fixtures/f8/prepare.mjs) 从工作区 F4·审查与超期·603098 新建[暂停副本](../../tests/fixtures/f8/copy.json)。仅在新副本设置测试正文、固定检查结果、审查引用及待补数据。第二章 5 条问题显示为 6 行批注，其中第 2、3 段同属一个原件待补组。第四章无问题。初次核对发现原件组露出内部键，已改用原件与证明材料名称。网页通过[本地浏览器脚本](../../tests/fixtures/f8/web.mjs)进入专用 DSH Web 插件，原型文件仅用于截图。

| 结果 | 证据 |
| --- | --- |
| [显示与定位记录](../../tests/fixtures/f8/view.log)，项目标签和三类来源齐全，纸面字体经浏览器核实 | [问题模式](../../tests/fixtures/f8/web/01-只看问题与三类批注.png) · [展开段落](../../tests/fixtures/f8/web/02-展开折叠段.png) · [全文](../../tests/fixtures/f8/web/07-本章全文.png) · [无问题](../../tests/fixtures/f8/web/08-无问题章.png) |
| 批注卡依次展开，检查项、待补操作和跨章往返可用 | [程序检查](../../tests/fixtures/f8/web/03-程序检查.png) · [AI 检查](../../tests/fixtures/f8/web/04-检查改写.png) · [待补](../../tests/fixtures/f8/web/05-待补操作.png) · [跨章首条](../../tests/fixtures/f8/web/06-跨章首条.png) |
| 整章编辑打开后取消，分册可进入。点一句打开重写后取消，未提交 | [菜单](../../tests/fixtures/f8/web/09-整章菜单.png) · [整章编辑](../../tests/fixtures/f8/web/10-整章编辑.png) · [分册](../../tests/fixtures/f8/web/11-分册.png) · [句操作](../../tests/fixtures/f8/web/12-点一句.png) · [重写对话框](../../tests/fixtures/f8/web/13-重写仅打开.png) |
| 台账 R001 原文定位到 U0287，侧栏高亮原文第 38 页与草稿第 5 页 | [原文对照](../../tests/fixtures/f8/web/14-对照.png) · [原文预览](../../tests/fixtures/f8/web/15-原文预览.png) · [本章 Word](../../tests/fixtures/f8/web/20-本章Word.png) |
| [入口记录](../../tests/fixtures/f8/jump.log)，⑥ 到第二章第 8 段 R001，④ 到第五章报价，进度到第二章首条 | [⑥ 提醒](../../tests/fixtures/f8/web/16-终稿提醒.png) · [问题位置](../../tests/fixtures/f8/web/17-终稿到审查问题.png) · [④ 到报价](../../tests/fixtures/f8/web/18-补填到报价问题.png) · [进度到首条](../../tests/fixtures/f8/web/19-进度到首条.png) |
| [保存记录](../../tests/fixtures/f8/edit.log)，第 7 段第一句从 1 人改成 2 人，第二句单独标为差样本。逐字核对整章，标记前后正文一致。仅两次 editDocument 请求 | [修改](../../tests/fixtures/f8/web/21-修改一句.png) · [保存](../../tests/fixtures/f8/web/22-保存后.png) · [差样本菜单](../../tests/fixtures/f8/web/23-差样本入口.png) · [意见](../../tests/fixtures/f8/web/24-差样本意见.png) · [重进后正文](../../tests/fixtures/f8/web/25-重进后正文.png) |
| [样式记录](../../tests/fixtures/f8/compare.log)，两侧都选中一句，按标签栏上缘对齐。680 px 窄屏正文滚动宽度和可用宽度均为 648 px | [原型](../../tests/fixtures/f8/web/27-原型doc.png) · [实页](../../tests/fixtures/f8/web/26-实页.png) · [并排](../../tests/fixtures/f8/web/28-原型与实页并排.png) · [窄屏](../../tests/fixtures/f8/web/29-窄屏.png) |
| [重启复核](../../tests/fixtures/f8/verify.log)，无手动选择时进入无问题章默认全文，回有问题章默认问题模式。手动切换后跨章保持。两条样本和暂停状态保留。源 F4 项目及专用实例 library、wiki、eval 的合并内容哈希前后一致 | [默认全文](../../tests/fixtures/f8/web/30-默认无问题.png) · [最终页面](../../tests/fixtures/f8/web/31-重启后复核.png) |

网页保留改句前固定的 AI 检查意见，改句后未重新调用模型复查。启动检查、继续、重试、重写与撤销的执行验证限于本地固定数据和宿主测试。
