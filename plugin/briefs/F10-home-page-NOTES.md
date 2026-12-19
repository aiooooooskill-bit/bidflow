# F10 首页改版审核记录

按本次任务说明，F9 已审核通过。依据 [F10 任务书](F10-home-page.md)、[交互原型 home()](../design/v3-interactive/index.html#L266)、[原型操作](../design/v3-interactive/index.html#L749) 和 [UI-V2-GAP 第四节](../docs/UI-V2-GAP.md#L38) 实施。已重建 [client.js](../bidflow/client.js)，未提交 Git，停在 F10 待审核。

[原型与专用 Web 首页并排图](../../tests/fixtures/f10/web/19-原型与实页并排.png)　·　[原型](../../tests/fixtures/f10/web/18-原型.png)　·　[实页](../../tests/fixtures/f10/web/17-实页.png)

左右均取 1256 px 宽的内容区，原型省去右侧空预览栏，实页省去 DSH 侧栏。实页在清除筛选后截取，完整保留 11 条待办和两组分包。原型有 2 条待办，因此左右列表的起始高度不同。下文单项截图保留 Web 宿主。

## 首页功能对照

| 改前 | 改后和验证点 |
| --- | --- |
| 暖色横条，有待办才出现 | [顶部待办](../preview/src/client-main.js#L679)始终显示“待你处理 N”。每个项目一行，首行放简称和关口名，第二行沿用 waitingLine 的补填数量和首项提示，其他关口复用现有关口说明。主按钮仍到对应关口。零条时显示“现在没有要你处理的关口。” |
| 暂停名单附在有待办的横条里 | 卡片下独立显示自动运行数、暂停数和项目名。排除父项目、已归档、已完成和读取失败项。只有④需要轮询补填明细。 |
| 统计在上，列表在下 | [首页](../preview/src/client-main.js#L804)依次为待办、项目、统计。统计默认折叠。“一同成长”的训练样本、知识页和待审数量链接移入展开区末尾，顶部导航保留。 |
| 进行中、已完成和独立归档页 | 三枚带数量的芯片在首页切换，回第一页并清空勾选。保存当前页签、时间、搜索和每页条数。搜索占位为“搜索项目名称、采购人”，仍检索项目名、简称、全称、采购人和编号。 |
| 各页都可勾选 | 只有已完成有本页全选、行复选框和“归档所选（N）”。进行中可以逐行归档。 |
| 项目、新建于、进度、当前、结果、操作 | [项目行](../preview/src/client-main.js#L715)为项目、当前、递交截止、结果、操作。保留简称和不同的全称或项目名，创建时间降序。去掉进度条和创建时间列。当前列显示关口编号与等你处理、运行中与步骤、已暂停与继续、已出终稿或已归档。未开始和出错沿用原状态。仅终稿显示登记结果或未登记，其他项目显示“—”。 |
| 开始、继续、合册下载、归档等行链接 | “⋯”按状态提供开始、继续、暂停、登记投标结果或归档，已归档只有恢复。待确认关口通过顶部按钮或项目名进入。沿用项目头的合册下载、重跑、停止及⑥的终稿下载，首页不再放下载链接。首页暂停、继续和归档成功后就地刷新。 |
| 父子分包与原翻页 | 保留 [projectGroups](../preview/src/client-main.js#L638) 与 [Pagination](../preview/src/Pagination.js)，同父项目按包号排序，不拆页。页签数按子项目计，分页总数按组计。保留共 N 个项目、每页 10/20/30/40 条、上一页、页码、下一页、页数和跳至。 |
| 月年切换、时间段、四张指标卡和柱图 | [展开区](../preview/src/client-main.js#L761)保留原统计和组合筛选。选择时间段或柱子后，当前创建时间条件在表格上方可见，收起仍可清除。“清除”回到全部时间和第一页，保留查询和页签。重复点击同一柱子解除柱选，回到原时间段。 |
| 样式 | 首页使用已有 `--bf-*` 变量，暖色卡片、状态标签、表格、菜单、翻页和浅色统计卡按原型调整。行菜单沿用目录页的原生 popover 模式，可用 Esc 关闭，窄屏实测不裁切。共享翻页组件和其他页面样式未改。 |

**统计口径**　[折叠摘要](../preview/src/client-main.js#L234)的本月新建按本地自然月计，包含归档项目。进行中与已出终稿取前两枚芯片数量。中标、未中、未登记和有值时的未递交只计已完成页签。展开指标沿用原时间段口径，包括归档项目，未登记也包括尚未出终稿的项目。因此实测恢复后摘要未登记为 0，2026 年指标卡未登记为 17。

## 独立归档页并入清单

| 原功能 | 首页已归档页签 |
| --- | --- |
| 标题、归档说明、无归档提示 | 带数量的芯片、列表上方原说明和“还没有归档的项目”空态。筛选无匹配时使用列表空态。 |
| 项目简称、按归档时间排序 | 项目列保留名称。按任务要求统一改为创建时间从新到旧，支持搜索、分包和翻页。 |
| 归档于 | 移到项目名下，按 `meta.archived_at` 显示本地年月日。 |
| 归档时停在 | 移到已归档标签下。[读取归档快照](../preview/src/client-main.js#L704)中的关口、终稿或步骤名。未记录快照显示“—”。 |
| 恢复 | [行菜单只提供恢复](../../tests/fixtures/f10/web/15-已归档仅恢复.png)。保留 [restoreProject](../preview/src/client-main.js#L1623) 的会话恢复和失败回滚。恢复后按 done 切回已完成或进行中，重置搜索、时间和页码。 |

删除 [GrowthPage.js](../preview/src/GrowthPage.js) 末尾的 ArchivePage 和入口导入、pageLogic 导出，删除独立路由、占位标题映射、分支渲染、专用轮询判断和 [knowledge.css](../preview/src/knowledge.css) 中的归档壳及表格样式。首页通过原 statistics 获得归档项目。未加重定向。旧进度条和旧分包行标题也已删除。[源码和构建物核查](../../tests/fixtures/f10/bundle.log)

## 递交截止的取值

- [列表及统计](../bidflow/index.js#L61)已有 `fields.deadline`，沿用 [factsForPage / parseDeadline](../bidflow/host/workflow.js#L12) 解析 `out/facts.json → 递交截止时间.value`。多来源冲突沿用正文优先。
- 列表原先缺少未解读时的值。仅在没有解析到截止时间且 facts 步骤未完成时，[读取建项识别](../bidflow/host/files.js#L318)的 `lots.json → recognition.deadline.time`。子包复用 [原有父子关系校验](../bidflow/host/files.js#L253)，从父项目取同一份识别结果。投标日期 bidDate 不参与。没有值时，卡片省略整段，表格用“—”。
- [日期显示](../preview/src/client-main.js#L664)按浏览器本地年月日计算自然日差。同日未到时显示还有 0 天，已过具体时刻显示“已过截止”。完整时间保留在 time 元素中。
- 后端只补项目列表的截止值。未改引擎、运行、登记、归档、恢复或模型设置。

## 定向测试与构建

[前端和 Host 检索结果](../../tests/fixtures/f10/grep-js.log)　·　[Python 检索结果](../../tests/fixtures/f10/grep-py.log)

直接修改本地 [client.test.mjs](../bidflow/test/client.test.mjs) 和 [host.test.mjs](../bidflow/test/host.test.mjs)。保留“知识库、一同成长和归档页使用夹具副本…”用例名，断言目标改为首页。另改父子项目和分页状态用例。没有复制测试文件。

```sh
export TMPDIR="$PWD/tests/fixtures/f10/tmp" PYTHONDONTWRITEBYTECODE=1
rg -n 'listProjects|statistics\b|bf-project-table|归档所选|已归档|归档页|待你处理|首页|全部项目|创建时间|新建于|项目列表|\bOverview\b|\bArchivePage\b|分页限制|filtersFrom|bf-archive|bf-todo|翻页|projectGroups|递交截止解析|递交截止优先|没有有效的日期' plugin/bidflow/test tests -g '*.test.mjs' -g '!**/fixtures/**'
rg -n 'status_json\(.+\).*(meta|archived)|archived_at_step|meta\(\)\[.lot.|children.*parent|list_projects|项目列表' tests -g 'test*.py'
npm --prefix plugin/preview run build
node --test --test-name-pattern='^按创建月份和年份统计|^分页限制页码|^知识库、一同成长和归档页使用夹具副本|^新建、改归属、投包卡片|^亮色变量' plugin/bidflow/test/client.test.mjs
node --test --test-name-pattern='^递交截止解析|^递交截止优先|^没有有效的日期|^页面 RPC 与对话工具共享项目状态|^上传创建、重名和大小校验|^引擎超时返回可读错误|^先读 Word 段章数|^Host 和工具共享关口|^多文件分包、人工归属' plugin/bidflow/test/host.test.mjs
PYTHONPATH="$PWD/tests" .venv/bin/python -m unittest -v test_shell test_files_lots test_wiki_growth
```

| 日志 | 结果 |
| --- | --- |
| [构建](../../tests/fixtures/f10/build.log) | 已生成插件客户端，13,880,979 字节 |
| [客户端](../../tests/fixtures/f10/client.log) | 5 通过，0 失败，2523.55 ms。待办未来、无日期、过期和空态，运行步骤和暂停说明、操作回调、三页签计数、选择、分包、列、分页、统计展开和清除、归档快照和恢复入口 |
| [Host](../../tests/fixtures/f10/host.log) | 9 通过，0 失败，13290.09 ms。覆盖指定三项、列表与工具、项目增删、截止解析优先级、未解读及父子包取值 |
| [Python](../../tests/fixtures/f10/python.log) | Host 有改动，执行 grep 命中的三个文件。44 项，3.848 s，OK |

## 专用 DSH Web

[实例核验脚本](../../tests/fixtures/f10/instance.command)核对 npm 父进程、DSH 子进程、工作目录、DSH_HOME、五个工作区路径和监听端口，与 F9 留下的进程记录一致。每次重建后仅停止核对过的实例，待端口释放后从仓库根目录执行 `./tests/dsh-web.command`。[进程记录](../../tests/fixtures/f10/instance.log)为 67536 → 72836 → 74742，全程 127.0.0.1:3080。最后的实例保留运行。

[副本清单](../../tests/fixtures/f10/copies.json)和[准备及核验脚本](../../tests/fixtures/f10/check.mjs)只在专用工作区 projects 下新增两个暂停副本，不带原会话绑定。F4·独立确认和 F2·补填核对的旧状态缺少 focus，按现有测试夹具方式在新副本中设置为与 views 一致的 done。F10·补填·986657 的 facts 截止时间设为 2026-12-24 14:00，用于核验还有 5 天。F10·终稿·986657 用于唯一一组页面写操作。

```sh
node tests/fixtures/f10/check.mjs
zsh tests/fixtures/f10/instance.command restart
zsh tests/fixtures/f10/instance.command
node tests/fixtures/f10/web.mjs write
node tests/fixtures/f10/web.mjs restore
node tests/fixtures/f10/web.mjs read
node tests/fixtures/f10/web.mjs verify
node tests/fixtures/f10/check.mjs verify
```

[Chrome 核验脚本](../../tests/fixtures/f10/web.mjs)限制写请求的项目名、方法及次数。上面列的是本次执行步骤，写入已完成，复查用 read 和 verify 即可。原型只用于截图。

| 验证 | 截图及结论 |
| --- | --- |
| 待办和项目表 | [11 项待办](../../tests/fixtures/f10/web/01-各关口待办.png)可见 ① 至 ⑥、④ 全文 23 处待补、未来和过期时间。[列表与分页](../../tests/fixtures/f10/web/02-项目表与翻页.png)包含撮合两包及邮储一包，未解读行分别显示 08-06 和 01-27。[暂停菜单](../../tests/fixtures/f10/web/03-暂停菜单.png)和[窄屏菜单](../../tests/fixtures/f10/web/11-窄屏菜单.png)可见继续与归档。 |
| 翻页、查询和选择 | [第二页](../../tests/fixtures/f10/web/04-第二页.png)经下一页、跳至 1、页码 2 核验。每页 20、30、40 都回到 1 / 1，17 行属于 16 组。[按采购人查找](../../tests/fixtures/f10/web/05-采购人搜索.png)、[已完成勾选](../../tests/fixtures/f10/web/06-已完成选择.png)和切页签清空选择已核对。 |
| 统计 | [按月](../../tests/fixtures/f10/web/07-按月统计.png)选择全部时间，点 [11 月柱子](../../tests/fixtures/f10/web/08-柱图已筛选.png)后 0 项，[清除](../../tests/fixtures/f10/web/09-清除后.png)恢复 56 组。切[按年](../../tests/fixtures/f10/web/10-按年统计.png)点 2026 年，再清除和收起。[最终只读日志](../../tests/fixtures/f10/read.log)为 PASS read。 |
| 登记和归档 | [登记入口](../../tests/fixtures/f10/web/12-登记入口.png) → [登记中标](../../tests/fixtures/f10/web/13-登记结果.png) → [确认归档](../../tests/fixtures/f10/web/14-确认归档.png)。[写入日志](../../tests/fixtures/f10/write.log)记录 result 和 archive 各一次。归档成功，首次浏览器在截恢复菜单前关闭。 |
| 恢复和重进 | 重开后核实已归档及中标，[恢复菜单](../../tests/fixtures/f10/web/15-已归档仅恢复.png)只有恢复。只提交一次 restore，未重复前两项。[恢复后](../../tests/fixtures/f10/web/15b-已恢复.png)自动回到已完成，[重新进入](../../tests/fixtures/f10/web/16-重进已恢复.png)仍为中标。[恢复日志](../../tests/fixtures/f10/restore.log)和[重进日志](../../tests/fixtures/f10/verify.log)均通过。 |

**核验边界**　工作区有 40 个旧项目副本的 state 缺少 focus，引擎返回读取错误。沿用现有列表口径，错误项仍计入进行中，在全部时间可见，没有创建时间时不进入月份。实测进行中 57，其中可读 17 个，11 条待办、6 个暂停、0 个自动运行。[读取记录](../../tests/fixtures/f10/read.log)列出错误样例与计数。未修补旧项目。无待办、无截止、运行中的步骤和暂停、继续回调由客户端用例覆盖，页面未启动任何流程。

[最终核验](../../tests/fixtures/f10/audit.log)排除两个新增副本后，专用工作区既有 projects、eval、library 和 wiki 的合并 SHA-256 前后同为 `b2188e4894ac572e26fe61e99b07997f7dba3b9838ad4a8a549192c683cf267b`。终稿副本已恢复，保留中标和“F10 首页核验”备注。未跑 suites.sh、全流程或真实模型，未使用受限目录，未修改实例通道、密钥或真实数据，未操作权限弹窗。测试和截图均在本地忽略范围。
