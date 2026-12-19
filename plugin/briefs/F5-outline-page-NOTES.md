# F5 · ② 目录页审核记录

2026-12-18 · 待审核

[原型 g2 与专用 Web 并排对比](../../tests/fixtures/f5/web/00-g2与目录并排.png)　[专用 Web 完整页面](../../tests/fixtures/f5/web/01-目录与待核对.png)

并排图左侧为原型的 2 卷 8 章示例，右侧为 P2浦发测试副本的 1 卷 14 章。两侧从关口栏开始，按相同像素比例排列。实页保留了原型未展示的放弃任务提示、不响应理由和改判入口。多卷连续编号另用上海银行的 2 卷 18 章夹具验证。

## 功能保留对照

依据为 [F5 任务书](F5-outline-page.md)、[交互原型](../design/v3-interactive/index.html) 的 `g2`、`aiOutline`、`assign` 与章节操作，以及 [UI-V2-GAP 第二节第 2 条](../docs/UI-V2-GAP.md)。

| 功能 | 改前 | 改后 |
| --- | --- | --- |
| 关口摘要与确认 | 目录页自带关口区 | F2 共用 `GateBar` 显示卷章、格式依据、台账总数、没有去向和已交逐条审查数。任务放弃数另起一行。主按钮为“确认目录，继续” |
| 按意见调整 | 原关口区内的操作和状态 | 右侧“让 AI 按意见调整…”或“继续调整”。摘要下保留调整中、失败、已调整、撤销入口与锁定提示。只读时禁止编辑 |
| 没有去向 | 右栏折叠卡 | 主区最上方暖色卡。放弃任务排在前面并标记“任务放弃，待核对”，同组按台账顺序。保留编号、摘要、看原文、逐条指定和全部交给逐条审查。清空后整卡移除 |
| 不响应 | 右栏折叠卡 | 紧随暖色卡，默认展开。显示编号、摘要、已有理由及理由所引条目的当前归章，未归章也标明。可用下拉框改判 |
| 分批与反馈 | 侧栏内展开查看 | 两组各先显示 10 条，独立分批展开并可收回。单条保存成功后在下拉框旁短暂显示 ✓。最后一条没有去向的条目移走时，反馈显示在关口栏 |
| 章节与写法 | 主区按卷列章、拖动排序 | 表格按章节、写法、条目、操作排列。全书连续编号，保留写法说明、模板起止范围定位、卷内拖动和方向键排序 |
| 章节编辑 | 详情中改名、删除，表下新增 | 每章“⋯”菜单含改名、上移、下移、删除章节。首章禁上移、末章禁下移。每卷表下保留“＋ 新增章节”，可选写法 |
| 章节详情 | 点章节打开右侧详情 | 仍由 `renderDetails` 展示条目、原文和证明组，保留勾选条目与移动弹窗 |
| 全文格式要求 | 右栏默认收起 | 移至末卷表下，默认收起，保留指定到某一章 |

## 文件和计数

- [OutlinePage.js](../preview/src/OutlinePage.js) 复用 `GateBar`、`SourceLocations` 和原有目录命令。沿用 `volumes`、`ledger`、`buckets`、`unresolved`、`format_heading`、`skip_reasons` 和 `adjustment`，没有新增字段。P2 的格式依据没有单一章号，显示“按招标文件格式编排”。上海银行显示“按招标文件第六章格式编排”。
- 关口栏的“交给逐条审查”只计已进入 `buckets.review` 的条目。暖色卡另列确认时自动转交的数量，排除放弃任务中尚未改判的条目。手动选择“全部交给逐条审查”会处理当前所有没有去向的条目。
- 样式只改 [outline.css](../preview/src/outline.css)。沿用现有 `--bf-*` 颜色变量，主区最大宽度 980px，表格列宽按 52%、28%、12%、8% 分配。调整了暖色卡、间距、序号、说明文字、下拉框、菜单和详情布局。未改全局样式。
- 已重建 [client.js](../bidflow/client.js)。未改目录后端、数据结构、归章题面或 wiki，未新增依赖。跨页视觉统一留待单独校对。

## 构建和指定用例

直接改了本地 [client.test.mjs](../bidflow/test/client.test.mjs) 中的两条原用例和 [host.test.mjs](../bidflow/test/host.test.mjs) 中的一条原用例。以下命令从仓库根目录运行。

```sh
npm --prefix plugin/preview run build
export PYTHONDONTWRITEBYTECODE=1 TMPDIR="$PWD/tests/fixtures/f5/tmp" PYTHONPATH="$PWD:$PWD/tests"
node --test --test-name-pattern='插件主页面渲染两套项目夹具副本.*目录|目录模板支持起止范围' plugin/bidflow/test/client.test.mjs
node --test --test-name-pattern='目录 RPC 在夹具副本上编辑、调度本地假模型、撤销并放行 ②' plugin/bidflow/test/host.test.mjs
```

```text
已生成插件客户端（13,876,429 字节）。
✔ 真实原文和台账按首次引用排序、按小节合并，目录模板支持起止范围
✔ 插件主页面渲染两套项目夹具副本的进度、原文、解读、目录、项目设置和资料
tests 2    pass 2    fail 0    skipped 0
✔ 目录 RPC 在夹具副本上编辑、调度本地假模型、撤销并放行 ②
tests 1    pass 1    fail 0    skipped 0
```

完整输出见[构建](../../tests/fixtures/f5/build.log)、[客户端](../../tests/fixtures/f5/client.log)、[宿主](../../tests/fixtures/f5/host.log)。测试中发现两组连续展开时后一组会覆盖前一组的展开状态，已改为在当前状态上逐组更新，复跑通过。宿主用例沿用本地固定回答，验证编辑、调整、撤销、改判及放行。后端未改，未跑 Python 单测、总套件或全流程。

## 专用 Web 核验

代码变化后核对监听进程、父进程、工作目录、`DSH_HOME` 和数据目录，停止原专用进程，从仓库根目录用 `./tests/dsh-web.command` 重启。使用默认 `127.0.0.1:3080`，最终监听 PID 为 59722。见[进程记录](../../tests/fixtures/f5/instance.log)。

只在 `tests/.dsh-web/workspace/projects/` 下新建的三个 P2浦发副本上操作。副本名分别为 `F5·目录核对·mxt3f5fl`、`F5·目录操作·mxt3f5fl`、`F5·调整状态·mxt3f5fl`。以下截图均来自专用 DSH Web，并排图左半取自原型。浏览器只打开、取消调整对话框，未提交意见或点击继续调整。调整状态与撤销前备份由本地夹具设置。

| 副本与核验 | 实测结果 | 截图 |
| --- | --- | --- |
| 目录核对 · mxt3f5fl | 246 条台账，3 条没有去向、79 条交给逐条审查。R006 为任务放弃，排在 R002、R003 之前。点击看原文定位第 5 页并高亮。3 条不响应默认展开，R134 显示归入 V1C01，R002 显示未归章 | [首页](../../tests/fixtures/f5/web/01-目录与待核对.png) · [原文](../../tests/fixtures/f5/web/07-原文定位.png) |
| 同一副本的查看操作 | 调整对话框可打开并取消。报价章右侧显示 8 条，可打开移动弹窗。全文格式要求默认收起，展开后有 9 条 | [调整](../../tests/fixtures/f5/web/02-调整对话框.png) · [菜单](../../tests/fixtures/f5/web/03-章节菜单.png) · [详情](../../tests/fixtures/f5/web/04-章节详情.png) · [移动](../../tests/fixtures/f5/web/05-移动条目.png) · [格式](../../tests/fixtures/f5/web/06-全文格式要求.png) |
| 目录操作 · mxt3f5fl | 69 条没有去向、16 条不响应，首批各 10 条，分别展开至 20 和 16 条。R006 转逐条审查后待核对提示消失。R001 从不响应改判到 V1C01，原理由同步移除。剩余 68 条全部转交后暖色卡消失，逐条审查共 69 条 | [首批](../../tests/fixtures/f5/web/08-两组各十条.png) · [指定去向](../../tests/fixtures/f5/web/09-放弃条目指定审查.png) · [改判](../../tests/fixtures/f5/web/10-不响应改判.png) · [清空](../../tests/fixtures/f5/web/11-无未分配卡.png) |
| 同一副本的章节操作 | 第一章改名后下移、上移，拖动两次恢复顺序。新增“补充材料”原件章并经菜单确认删除，恢复 14 章。页面顺序与副本保存结果一致 | [改名](../../tests/fixtures/f5/web/12-改名.png) · [拖动后](../../tests/fixtures/f5/web/13-真实拖动排序.png) · [删除确认](../../tests/fixtures/f5/web/14-删除章节确认.png) |
| 调整状态 · mxt3f5fl | 调整中可继续、禁止确认。失败提示保留原目录。锁定时菜单和去向禁用。首次连续切换状态时浏览器会话中断，分开重跑均通过。网页点击“撤销这次调整”后首章由“受邀单位概况”恢复为“单位基本情况”，目录完整内容与备份一致 | [调整中](../../tests/fixtures/f5/web/15-调整中与继续.png) · [失败](../../tests/fixtures/f5/web/16-调整失败.png) · [只读](../../tests/fixtures/f5/web/17-只读.png) · [已调整](../../tests/fixtures/f5/web/18-已调整与撤销.png) · [撤销完成](../../tests/fixtures/f5/web/19-撤销完成.png) |

浏览器记录见[查看](../../tests/fixtures/f5/web-main.log)、[编辑](../../tests/fixtures/f5/web-edit.log)、[状态](../../tests/fixtures/f5/web-state.log)、[撤销](../../tests/fixtures/f5/web-undo.log)。未调用真实模型，未修改通道或密钥，未处理权限弹窗。

最终执行 `node tests/fixtures/f5/prepare.mjs check`。[校验结果](../../tests/fixtures/f5/check.log)显示三个副本都暂停在 ②，正文分节和写作等待，台账未变。专用工作区的 P2浦发原项目及 library、wiki、eval 的 SHA-256 与操作前一致。测试和截图保留在本地，未提交 Git。
