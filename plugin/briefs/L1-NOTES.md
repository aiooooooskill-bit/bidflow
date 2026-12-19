# L1 企业资料库与项目解绑

2026-12-14 按 [L1 任务书](L1-library-decouple.md) 和[总方案第一节](../docs/LIBRARY-REDESIGN.md)完成。企业资料库只读取库内素材。项目 ③④⑤⑥ 继续取用资料，项目审查缺件只在 ⑥ 展示。

## 结果与证据

- [资料库快照](../../bid/library_manage.py#L585)保留 `profiles`、`modules`、`qualifications`、`finance`、`people`、`cases`、`excluded` 七个顶层字段。删除顶层 `project`、`usage`、`team`、`missing`。模块自身的 `usage` 仍是“适用场景”，可搜索、编辑和保存。
- 在同一份上海银行临时副本上，用 Python 审计钩子对比改动前后各一次快照调用。旧实现枚举项目目录 1 次、打开项目文件 8 次，读出 35 个选用编号、7 个岗位和 14 条缺件。新实现两项访问计数均为 0。旧快照去掉上述四个字段后与新快照完全相同。
- [⑤ 补填](../../bid/written_pages.py#L76)接收原样迁入的 `_rows`（76–77 行）和 `_team`（80–102 行）。已核对两个函数的源文本完全一致。`fill_page` 第 135 行用本项目正文识别岗位。上海银行副本前后依次为项目负责人、实施负责人、实施工程师、数据核验工程师、售后工程师、客服专员、培训工程师。
- 已检查 `bid/cli.py`、`plugin/bidflow/index.js` 及 `host/`。通用 `library` 命令与 RPC 直接返回引擎结果，没有独立的关联命令或字段拼装。保留项目侧 `libraryPath` 和资料库预览授权会话“bidflow · 资料库”。

## 删除清单

以改动前保存的工作区副本为基准，按 `git diff --no-index --numstat` 计行，改写一行计一次删除和一次新增。下表的前端文件均在 `plugin/preview/src/`。

| 文件 | 删除行 | 新增行 | 内容 |
| --- | ---: | ---: | --- |
| `bid/library_projects.py` | 182 | 0 | 整文件删除，移走岗位识别，删除项目遍历、选用统计、审查及缺件解析 |
| `bid/library_manage.py` | 3 | 1 | 删除导入、快照取数及返回值展开 |
| `bid/written_pages.py` | 1 | 29 | 删除跨模块导入，接收两个函数及间隔空行 |
| `LibraryPages.js` | 11 | 4 | `ModuleList` 删除最近项目列，四列宽度恢复为 48%、16%、12%、24%，空行跨四列。删除弹窗只保留 `libDeleteModule` 说明，去掉缺件上传的标题预填 |
| `LibraryModule.js` | 9 | 2 | `ModulePage` 删除选用详情卡、空状态及专用依赖 |
| `LibraryDocuments.js` | 9 | 4 | `DocumentsPage` 删除缺件卡标题、条目和按缺件上传的入口，保留查询截图时效说明 |
| `LibraryRecords.js` | 19 | 8 | `PeoplePage`、`PersonEditor` 删除团队卡及证件缺件提示。`CasesPage`、`CaseEditor` 删除两处缺件提示和合同页审查要求 |
| `LibraryUI.js` | 12 | 0 | 删除 `MissingRefs` 组件 11 行及空行 1 行 |
| `library-locale.js` | 10 | 0 | 删除 10 条不再使用的文案 |
| `library.css` | 4 | 0 | 删除缺件卡内边距 1 条和 `bf-lib-missing-*` 样式 3 条 |
| **产品源码合计** | **260** | **48** | **净减 212 行** |

原项目扫描文件的 7 个废弃函数合计 127 行，按函数定义至末行统计。`_file` 7 行、`_json` 5 行、`_review` 11 行、`_missing` 21 行、`project_evidence` 60 行、`_passed_pick` 10 行、`_pick_time` 13 行。另有 25 行函数迁移，文件说明、导入、常量及空行共 30 行。

逐项核对调用后，从 `library-locale.js` 删除以下 10 项，每项 1 行。

- 5 个带参数的文案键为 `libReviewCount`、`libTeam`、`libContractRule`、`libDeleteUsed`、`libAlsoUsed`。
- 5 条固定文案为 `已选用`、`未选用`、`适用`、`没有项目选用过此模块。`、`建好人员后，项目里直接选人，一次带出全部信息。`。④ 对“适用”的判定直接使用业务值。

“被哪些项目用过”和“招标文件要过、资料库里还没有的”只在组件中各占 1 行，已随卡片删除。`plugin/bidflow/locale/{zh,en}.json` 只有插件元信息，均无相关文案，改动 0 行。

页首说明、人员与业绩互相关联、业绩与典型项目案例模块关联、`caseScans` 三个上传位置均保留。⑥ 继续为上传弹窗预填证件类型。未改 `library/README.md`。

## 全仓库搜索

从仓库根目录运行下列命令，包含隐藏文件、被忽略的测试和构建产物。只排除 Git 内部目录，按完整字段名匹配。

```sh
rg --hidden --no-ignore -g '!.git' -n -o 'project_evidence|library_projects|data\.(usage|missing|team|project)\b|MissingRefs'
```

- 七项在产品代码、测试、构建产物中均为 **0 命中**。文字记录只在任务书 17 处、总方案 2 处和本说明 6 处。
- 去掉字段边界后，源码多出 3 处，逐一核实为复数 `data.projects`。`GrowthPage.js` 第 77、145 行用于成长页数据集，`client-main.js` 第 717 行用于总览，均保留。
- 已删除的 5 个 `lib*` 文案键及缺件专用样式在前端源码和生成的客户端中均为 0 命中。“被哪些项目用过”在客户端测试中只用于否定断言。

## 测试与构建

测试使用 `tests/fixture_workspace.py` 和 `tests/fixture-workspace.mjs` 生成的临时副本。Client 测试直接加载 `plugin/bidflow/client.js`，因此先构建供小范围验证，再依次运行下表五项。

| 执行目录 | 命令 | 结果 | 验证要点 |
| --- | --- | --- | --- |
| 仓库根目录 | `.venv/bin/python -m unittest discover -s tests` | 97/97 通过 | CLI 快照、⑤ 岗位列表、库内关系及项目取用资料 |
| `plugin/bidflow` | `node --test test/host.test.mjs` | 29/29 通过 | Host 快照、独立授权会话、⑥ 审查与回写复审 |
| `plugin/bidflow` | `node --test test/client.test.mjs` | 16/16 通过 | 资料库静态渲染、模块表头及列宽、库内关联和三个合同扫描件入口 |
| 仓库根目录 | `node --test tests/review-unhandled.test.mjs` | 3/3 通过 | ⑥ 缺件提醒、取消、继续和跳过 |
| `plugin/preview` | `npm run build` | 通过 | 重新生成的客户端与测试加载版本 SHA-256 一致 |

- `tests/test_library.py` 删除 16 行、新增 20 行。移除旧关联测试，改用 `bin/bid library snapshot --json` 比较空项目目录与上海银行副本。后者有选用结果和 330 条本轮审查结果，状态确认 ④、⑥ 均已通过。新断言在旧实现上因四键齐全而失败，修改后通过。
- `tests/test_written.py` 删除 0 行、新增 2 行。将原岗位数断言移到 ⑤ 补填接口，核对 7 个名称和顺序。
- `plugin/bidflow/test/host.test.mjs` 删除 0 行、新增 7 行。在现有 ⑥⑦ 流程中，复制项目前取一次快照，确认 ⑥、回写复审到达 ⑦ 后再取一次。Host 和 CLI 均断言四个顶层键不存在，前后完整快照深度相等。
- `plugin/bidflow/test/client.test.mjs` 删除 9 行、新增 12 行。用上海银行和 P2浦发副本检查资料库各页，断言无两项目名称、使用记录、岗位卡和审查提示。保留人员与已转换业绩的正向检查。另在副本中触发模块删除弹窗，核对说明只有“删除后，以后的项目不再能选它。”，未提交删除。
- 构建产物 `plugin/bidflow/client.js` 删除 129 行、新增 128 行，体积从 13,809,109 字节降至 13,805,122 字节。测试和生成文件均未计入产品源码行数。

## 真实数据与夹具核对

按相对路径递归列出目录及文件，含根目录和隐藏项。目录记为 `dir`，文件记为内容的 SHA-256。各清单按路径排序，以 UTF-8 写成两空格缩进的 JSON，前后逐字节比较。

首轮五项均通过。19:24:51，真实 `projects/P2浦发/` 下的 `state.json`、`samples/human.jsonl`、`out/picks.json`、`out/views/15-资料选用.md` 同时变化。人工记录末尾新增一条 `pick` 操作，目标为 `V1C12S06`，去掉该行后的内存摘要与原文件一致。首轮项目清单由 `69eb3363eb5a87069405ed0414ce4450d013eee17f801bda6dbf4a962b341d48` 变为下表值。Python 和 Host 测试中的选用操作只针对上海银行副本。无法确定首轮写入进程。未回退或覆盖真实数据。

19:26:45 至 19:29:03 重新执行上表全部五项，145 项测试和构建再次通过。复验期间四个真实目录共 4,602 个文件、418 个目录，路径和文件摘要全部相同，夹具也完全一致。

复验时在临时目录给 Python 和 Node 测试进程加了文件访问审计。所有引擎子进程的项目路径都指向临时目录，未记录对真实目录下文件的读写。脚本最初把 377 对目录打开和删除事件按当前目录解析，逐对检查并单独重现夹具清理后，确认这些相对目录名由 `shutil` 配合临时目录的 `dir_fd` 使用。审计脚本未写入仓库。

| 核对目录 | 文件数 | 目录数 | 复验前后相同的清单 SHA-256 |
| --- | ---: | ---: | --- |
| `projects/` | 4,214 | 373 | `e6fb9d4c57cc0502e839be21d7e1cb0d2ff0ebbb629dba6e78c7d0d760c4e0ed` |
| `library/` | 327 | 31 | `c5d166c1b94f505562b44d39202c0610a827bcf39a00da8956fad91dcab3975e` |
| `wiki/` | 40 | 10 | `5fd5b9702f4cbd4396a0275f1d5caad2bd33e8b6805d4f0de3826b5ad35a185a` |
| `eval/` | 21 | 4 | `a144d85d902b63fbc438b39c988b76324adadee01ad40e6941c57d6a7a886047` |
| `tests/fixtures/` | 611 | 93 | `475adcc35c5759a129734fb48c2c9631add654ee8c5d92f49be9b294e31f5c45` |

保留 DSH `^0.3.0-rc.1` 和 React 19 的现有打包方式。未安装依赖或插件，未启动或重启 DSH，未修改 DSH 配置。测试仅保留在本地，未暂存或提交 Git。
