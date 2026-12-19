# 第 5 批交付记录

2026-12-12 · ⑥ 处理审查结论、⑦ 确认终稿、分册与份数

[任务书](P3-5-review-assemble-volumes.md) · [第 5 批确认页](../design/v2-confirm/14-第5批待确认.html) · [第 4 批记录](P3-4-NOTES.md) · [第 6 批记录](P3-6-NOTES.md)

四项均按已确认的 A 方案实现。用本地模型按缺件归组，电子版与审查表都导出为 `.docx`，另存分册方案。Python、Host、客户端合计 101 项测试通过，构建通过。模型返回值用夹具模拟，桌面和本地模型实跑留待验收。

## 页面与确认图对照

[项目头部](../design/v2/ProjectHeader.dc.html)沿用项目导航、七个关口及合册下载。三页在 [DeliveryPages.jsx](../preview/src/DeliveryPages.jsx)，由 [client-main.js](../preview/src/client-main.js) 挂载和轮询。亮色样式在 [delivery.css](../preview/src/delivery.css)，引用现有私有颜色变量，文案在 [delivery-locale.js](../preview/src/delivery-locale.js)。原文入口统一为 [SourceLocations](../preview/src/SourceLocations.js) 的“位置1、位置2”。Word 走 [PreviewPanel](../preview/src/PreviewPanel.tsx)，按文件版本刷新。

### [⑥ 处理审查结论](../design/v2/Review.dc.html)

| 区块 | 实现与数据 |
| --- | --- |
| 关口条、概要 | 只有本轮选择审查、逐条审查已完成且存在本轮结果才显示统计。上海银行当前显示“⑤ 补填完成后可以做审查”。历史夹具仅在测试副本中显式装入。夹具共 330 条，满足 209，还要处理 121。说明按实际涉及的章生成。 |
| 不满足、右侧明细 | 15 条都在 V1C06 供应商资格证明资料。左侧按模型输出显示缺什么、说明、条数和操作。点组在右侧显示涉及章、逐条要求、原文位置、理由及操作后果，可改处理方式。每次展示 12 组，明细初显 6 条。测试中的 6、5、2、1、1 为模拟归组，产品没有写死组数或组名。 |
| 上传、业绩 | 复用资料库证件上传弹窗，按缺件名称预选查询截图或证明。保存到资质后标为“已补”，可继续上传。业绩列表支持多选、重选和空态跳转。撤销只撤项目关联，保留资料库文件。 |
| 人员、回写、留空 | “随人员一起补”跳 ⑤，仅展示项目负责人、实施团队和相应保存操作。可选“让 AI 回写”或“留空并批注”。后者在对应章标题加原生 Word 批注，跨章组仅列各章所涉编号。 |
| 待投标人提供、线下办理 | 夹具分别为 78 和 28 条。初显各 2 条，余下 76 和 26 条按次展开，每次最多增加 30 条。可去补填、勾选线下项、导出递交清单。与 ⑦ 共用勾选记录。 |
| 导出、跳过、提交 | 按设计稿放在顶部关口条。长表或列表展开后底部重复提供操作。跳过直接合册，提交后页内展示回写和复审进度。审查表为六列 Word 表格，含编号、要求摘要、结论、理由、所在章节、处理情况。 |

### [⑦ 确认终稿](../design/v2/Assemble.dc.html)

| 区块 | 实现与数据 |
| --- | --- |
| 说明、侧栏、确认 | 草稿可在分章写作完成后生成。侧栏预览当前页签对应的合一 Word。仅到达 ⑦ 可确认。尚有未勾项时先弹出“还有 N 项没勾，仍然确认？”，允许继续。确认后下载合一终稿，并切到终稿文件列表。 |
| 自动检查 | 重新打开已生成的合一 Word，检查正文宋体小四、标准字间距、1.5 倍行距、各节 A4，以及第一分节符前的项目名称和编号。上海银行依据为 R182、R323。自动项不接受人工改勾。 |
| 你来填、留空 | R007 限价只作提示，报价勾选由人确认，程序不核价。报价、税率、金额单元格留空并附 Word 批注。留空按正文与表格占位的实际出现次数统计。原副本未显式留空时有 309 处待补，测试把“日期”设为留空后显示 11 处留空。 |
| 线下与递交 | 从递交、格式类台账及事实表取得签章 R064、扫描 R052、装订 R185 和 R066、递交时间与地点。未审查时从递交台账补列其余 49 项。本轮有审查时用实际“线下办理”条目，夹具 28 项可一次展开，更长列表分段。支持整组和逐条勾选。 |
| 文件构成、下载、成长 | 构成按原目录显示封面、目录、商务 15 章、技术 3 章。下载行随导出方案变化，可跳分册页。⑦ 前终稿为空，旧终稿的下载及侧栏预览也被拦截。底部链接到“一同成长”。 |

### [分册与份数](../design/v2/Volumes.dc.html)

| 区块 | 实现与数据 |
| --- | --- |
| 两册、合成一册、保存 | 默认为原目录各卷单独出册。展开内容摘要后，可把章拖到另一册，或用“移至第几册”。章必须各出现一次，每册至少一章。合成一册和电子版均按原目录顺序，切回分册保留已调的归属。保存不改章号、正文、目录或重跑状态。 |
| 方案表、电子版 | 表内显示册名、首尾章、编号范围、章数、文件名和封面标记。电子版按确认页改为“可编辑 Word（WPS / Office 均可打开）”。签章后彩色扫描 PDF 由用户线下制作。 |
| 数字、装订、依据 | 按台账引用读原文，R065 解析出正本 1、副本 6、电子文档 1，读不到保留空值。可改份数。右侧按份数、分册、包装、封面、电子版列出原文入口，上海银行分别取 R065、R066、R068、R184、R052。 |
| 封面、封套 | 按页面当前方案生成，未保存的修改可用于本次打印。封面每纸质份一页，含正副本标记、册名、项目名、编号、投标人，日期和盖章处留空。封套按 R070 列采购人、项目名、编号、响应文件标记、截止时间前不得开启和供应商盖章栏，结合 R068 标电子文档。 |

## 引擎、文件及兼容关系

- [flow.py](../../bid/flow.py) 在 `review` 与 `rewrite` 间加模型步骤 `group`。⑤ 选择审查后依次为逐条审查、归组、⑥、回写、复审、生成草稿、⑦。步骤依赖、关口、进度页、归档、重跑和知识库索引按步骤名关联。旧项目已越过 ⑥ 时保留原进度。
- [归组规则](../../wiki/审查/不满足归组.md) 由 `wiki.rules` 加载。[review.py](../../bid/review.py) 通过现有出题、校验、补问和汇总流程核对字段、五种处理方式、本轮编号、完整覆盖和重复。没有不满足时产出空数组。补问耗尽不发布错误分组，停在 ⑥，可重试或跳过。
- [fix.py](../../bid/fix.py) 与 [build.py](../../bid/build.py) 按条目筛选。只有有效处理方式为“让 AI 回写”或实际已补资料的组参加。原件章单独生成清单补充说明，合册插入已选证件、业绩信息及扫描件，业绩摘要不读合同金额。复审仅更新相应编号。⑤ 直接合册跳过整段，⑥ 跳过保留已出结论并用 `review_bypass` 略过回写复审。
- [delivery.py](../../bid/delivery.py)、[volumes.py](../../bid/volumes.py) 与 [assemble.py](../../bid/assemble.py) 负责检查、计划及导出。合册步骤只出草稿。⑦ 在项目锁内发布终稿并登记确认。目录和页码为 Word 原生 TOC、PAGE 域。终稿无待补高亮，保留留空及报价批注。
- [Host](../bidflow/index.js) 沿用项目写入队列和临时 JSON 传参。[文件路由](../bidflow/host/files.js) 按关口和文件清单限制下载。`engines.dsh` 保持 `^0.3.0-rc.1`，React 和 React DOM 继续外置，沿用框架挂载样式，无新增依赖或会话状态服务。

以下路径均相对当前项目，资料库路径除外。

| 路径 | 用途 |
| --- | --- |
| `state.json`、`tasks/group/`、`answers/group/` | 调度状态、归组题目和回答。 |
| `out/review.json`、`out/views/12-审查结果.md` | 本轮逐条结论及复审后的更新。新页面不回退读取 `out/run6/` 或旧审查视图。 |
| `out/review-groups.json`、`out/review-actions.json` | 每组以组内最小 R 编号作标识，保存条目、对应章及建议方式。人工选择、已补状态、证件标识和业绩名独立存放。资料来自 `library/资质/` 和 `library/业绩/<项目名称>/业绩.md`。 |
| `out/review-originals.json`、`out/rewritten.json` | 原件清单补充说明和回写成功的章。普通正文沿用 `chapters.json` 与 `chapters_raw.json`。 |
| `out/volumes.json`、`out/final-check.json` | 分册归属、合一选项、三项份数和手动勾选。依据为 `out/outline.json`、`out/ledger.json`、`parse/units.jsonl` 和 `out/facts.json`。 |
| `out/docx/响应文件草稿.docx`、`out/docx/响应文件.docx` | 保留旧入口，分别对应本次草稿和确认终稿的合一电子版。草稿再生成不覆盖已发布终稿。 |
| `out/docx/草稿/`、`out/docx/终稿/` | 每个版本单独保存商务响应文件、技术响应文件或合一的响应文件，以及 `电子版（合一）.docx`、`递交清单.md` 和下载清单 `files.json`。方案切换时仅把上次清单中退出的纸册归档到 `out/_history/`。 |
| `out/docx/` 下的独立导出 | `封面.docx`、`封套标签.docx`、`审查表.docx`、`递交清单.md`。原待补视图仍在 `out/views/13-待补信息.md`。 |
| `samples/human.jsonl` | 归组处理与撤销、分册调整、检查勾选、终稿确认按现有人工记录口径追加。成长页沿用既有项目用途和样本统计规则。 |

## 命令和 RPC

查询用 `bin/bid <命令> <项目> --json`。写操作在项目名后加 JSON 对象或 `--input <文件>`。RPC 另带 `project`。

| CLI | Host RPC | 参数或返回内容 |
| --- | --- | --- |
| `review` | `review` | 本轮状态、计数、明细、组、已处理情况、可选业绩。 |
| `review-action` | `reviewAction` | `group`、`items`、`method`。上传传 `files` 文件名数组，可用 `append` 续传。业绩传 `cases` 名称数组。撤销传 `group` 和 `undo: true`。 |
| `assemble` | `assemble` | 自动检查、手动项、线下项、未勾数、留空和待补数、两版文件清单。 |
| `final-check` | `finalCheck` | `key` 或 `keys`，以及布尔值 `checked`。 |
| `volumes` | `volumes` | 原始册和章、当前 `plan`、装订要求、依据。 |
| `save-volumes` | `saveVolumes` | 直接提交 `plan` 内的 `layout` 二维章号数组、`merged` 布尔值、`copies` 份数对象。 |
| `export-delivery` | `exportDelivery` | `kind` 可选 `review`、`checklist`、`covers`、`labels`、`draft`、`final`。封面与标签可附 `plan`。终稿仅读取已确认版本。 |

关口沿用 `gate`，草稿兼容 `export --draft` 和 `exportDraft`。下载走 `api/bidflow/download`，分册行带 `project`、`file` 和 `edition=draft|final`。旧入口和独立导出不传版本。

## 测试结果

在临时工作区复制代码、项目和资料库后运行全部测试，上海银行用例另建临时副本。构建使用工作区既有工具链。没有安装包、启动 DSH 或更改 `~/.dsh`。开工前后对真实 `projects/`、`library/` 的文件路径和 SHA-256 清单排序比对，均为 1,924 个文件，差异为零。

| 工作目录与命令 | 本轮结果 |
| --- | --- |
| 副本根目录 `.venv/bin/python -m unittest discover -s tests` | 66 项通过，45.541 秒 |
| 副本 `plugin/bidflow` 中 `node --test test/host.test.mjs` | 22 项通过，0 跳过，65.798 秒 |
| 副本 `plugin/bidflow` 中 `node --test test/client.test.mjs` | 13 项通过，0 跳过，9.752 秒 |
| 工作区 `plugin/preview` 中 `npm run build` | 通过，更新 [client.js](../bidflow/client.js)，13,790,078 字节 |

- [引擎用例](../../tests/test_delivery.py)覆盖非法编号、重复、遗漏、枚举、空结果、跨章、补问与失败重试、撤销、上传、业绩、回写范围、复审与 Word 批注。一个用例直接从副本的 V1C09 待办起步，仅替换模型返回值，用现有调度器逐步推进到 ⑦ 确认。另一个用例选中 12 条，复审后其余 3 条仍保留原结论。
- 核对两册 15 / 3 章、合一 18 章、将 V1C15 换册后的实际章标题、切换后目录中文件数与旧分册归档。原目录与正文逐字节一致。核对封面 7 页、标签 15 页的分页符，目录及页码域，自动检查的通过与失败，⑦ 前后文件和重跑归档。审查表有 330 行数据及 1 行表头。
- [Host 用例](../bidflow/test/host.test.mjs)覆盖 7 个新增 RPC、模拟模型调度、勾选与撤销、下载权限、清单和越界文件名。[前端用例](../bidflow/test/client.test.mjs)静态渲染三页和人员筛选，核对真实空态、夹具数字、位置组件、分段显示、换册和预览路径，无内部原文编号或金额输入框。
- 另在新副本回读合一草稿、商务册及电子版。每份文件的两张报价表合计 10 处报价和税率单元格均为空且带批注，招标方给出的每年 620000.00 元限价保留。

## 桌面验收待办

以下为真模型验收顺序。本轮没有连接模型或启动 DSH。先确认本地模型服务可用。默认地址为 `http://127.0.0.1:8000/v1/chat/completions`，模型名沿用 [runner.py](../../bid/runner.py)。服务配置不同时给每条 `run` 补上 `--url` 和 `--model`。

在仓库根目录的同一终端按顺序执行。先创建隔离副本并导出三个路径，后续命令只在该终端使用。不要把历史审查结果复制成本轮结果。

```sh
set -eu
work="$(mktemp -d /private/tmp/bidflow-p35-accept.XXXXXXXX)"
p=上海银行
export BIDFLOW_PROJECTS="$work/projects"
export BIDFLOW_LIBRARY="$work/library"
export BIDFLOW_PENDING="$work/pending"
mkdir -p "$BIDFLOW_PROJECTS" "$BIDFLOW_PENDING"
cp -R "projects/$p" "$BIDFLOW_PROJECTS/$p"
cp -R library "$BIDFLOW_LIBRARY"
echo "$work"
bin/bid status "$p" --read-only --json
bin/bid run "$p" --until holes
bin/bid fill "$p" --json
```

1. 确认占位核对从 8/9 跑到 ⑤。以下示例仅在副本把日期标为留空。按本轮输出核对待补项，报价留给 Word。逐条审查结束后再做归组，检查是否停在 ⑥。

```sh
bin/bid save-fill "$p" '{"blanks":["日期"]}' --json
bin/bid gate "$p" 5 --confirm --review --json
bin/bid run "$p" --until review
bin/bid run "$p" --until group
bin/bid review "$p" --json
bin/bid tasks "$p" --step group --json
```

2. 以本轮返回的组为准。桌面检查上传、继续上传、选业绩空态、人员筛选、切换处理方式和撤销。命令行可用下列示例把第一组设为留空再撤销。没有组时略过该操作。若归组失败，执行 `bin/bid requeue "$p" --step group --json` 再跑归组。确认至少有一组适合回写或已补资料时，核对回写和复审范围。

```sh
bin/bid review "$p" --json > "$work/review-page.json"
group="$(.venv/bin/python -c 'import json,sys; a=json.load(sys.stdin)["groups"]; print(a[0]["id"] if a else "")' < "$work/review-page.json")"
if [ -n "$group" ]; then
  bin/bid review-action "$p" "{\"group\":\"$group\",\"method\":\"留空并批注\"}" --json
  bin/bid review-action "$p" "{\"group\":\"$group\",\"undo\":true}" --json
fi
bin/bid export-delivery "$p" '{"kind":"review"}' --json
bin/bid gate "$p" 6 --confirm --json
bin/bid run "$p" --until rewrite
bin/bid run "$p" --until rereview
bin/bid run "$p" --until assemble
bin/bid assemble "$p" --json
```

3. 到 ⑦ 后确认自动两项、未勾数、线下清单和终稿空态。以下示例保存当前方案。还可在副本修改 `plan.json` 的 `merged`、`layout`、`copies`，重新保存并导出草稿。桌面检查拖动、原文跳转、侧栏预览、未勾确认弹窗的取消和继续。CLI 的 `gate` 为直接确认。

```sh
bin/bid volumes "$p" --json | .venv/bin/python -c 'import json,sys; json.dump(json.load(sys.stdin)["plan"],sys.stdout,ensure_ascii=False)' > "$work/plan.json"
bin/bid save-volumes "$p" --input "$work/plan.json" --json
bin/bid export-delivery "$p" '{"kind":"covers"}' --json
bin/bid export-delivery "$p" '{"kind":"labels"}' --json
bin/bid export-delivery "$p" '{"kind":"draft"}' --json
bin/bid assemble "$p" --json
bin/bid gate "$p" 7 --confirm --json
bin/bid export-delivery "$p" '{"kind":"final"}' --json
bin/bid growth "$p" --step all --json
echo "$BIDFLOW_PROJECTS/$p/out/docx"
```

4. 用 WPS 和 Office 打开两册、电子版、审查表、封面和标签。更新域并核对实际分页、图片清晰度、留空及报价批注、签章处。桌面另开副本分别验证 ⑤ 不带 `--review` 和 ⑥ 使用 `--skip` 的直接合册路径。若通过插件验收，须让插件进程使用同一套副本路径，确认路径后再点写入操作。

## 与演示数据的差异及待确认口径

- 任务书描述项目已暂停。实读上海银行副本时没有 `meta.json`，引擎默认运行意图为 `running`，当前占位核对尚有 V1C09 未完成。页面分别使用调度状态和步骤状态。本轮无审查时不会显示历史 330 条，也不会开放已有旧终稿。真实资料库无业绩记录、人员为空。
- 技术卷首末章实际为“技术投标方案（技术响应方案）”和“供应商认为技术文件需要补充的其他内容”。显示目录原名。确认页示例的分组、留空数和勾选结果随本轮数据变化。
- 确认页要求每份一页，故 1 正 6 副生成 7 页，每页并列商务标和技术标。R068 允许纸质分装或合装，封套标签按分装备齐，默认 2 册 × 7 份加 1 份电子文档，共 15 页。R068 写“电子文档”，R070 写“电子版”，电子封套合写“电子文档（电子版）”。请在印制前确认是否沿用该包装口径。
- 全目录核对项如能按条目归章，使用该章。确无对应章时，留空批注放在封面响应文件标题，复审仍按全目录核对。需要补建章节时由用户在目录页处理。已确认终稿保留发布时的版本，后续改分册可另出草稿。如需替换终稿，从合册步骤重跑再确认。

## fix1

2026-12-13 · [任务书](P3-5-fix1.md) · 各纸质册的 Word 自带封面和目录。上文独立生成封面的说明和验收命令已作废。打印前请在 Word 里按实际份别保留正本或副本字样。

### 知识页与默认值

[合册 / 封面与分册](../../wiki/合册/封面与分册.md) 归入方法论知识库的“合册”分类，对应 `assemble` 和关口 ⑦。“看它用在哪”可进入已运行合册步骤的项目分册页。两项配置放在可编辑正文的开头，保留首段两行列表格式即可在“修改这一页”中调整。提交后先进入待审，采纳后生效并写入页末变更记录和 [知识库日志](../../wiki/log.md)。

| 字段 | 缺省值 | 用法 |
| --- | --- | --- |
| 正副本标记 | 正本 / 副本 | 明确要求区分正副本时使用，填写 1 至 40 字的单行文字。 |
| 册标记来源 | 封面及封套 | 可改为“仅封面”。封面指定的册名标记优先，允许参考封套时再从分装标记要求中查找。 |

[wiki.py](../../bid/wiki.py) 每次读取当前生效页，缺页、字段缺失、重复或值无效时回退到相应缺省值。知识库共 28 页，5 个分类，19 条日志。

### 取值、保存与导出

- [volumes.py](../../bid/volumes.py) 从本项目台账、事实表的引用回查招标原文。正副本须有封面标记要求，仅列份数、装订、正本优先或封套要求均不触发。册名与原文要求标明的字样匹配，未找到依据的部分留空。上海银行副本由 R184 和 R070 得到“正本 / 副本 · 商务标”和“正本 / 副本 · 技术标”。P2 浦发虽有副本份数，封面标记仍为空。
- [分册页](../preview/src/DeliveryPages.jsx) 每册一格，可点旁边的“位置”核对原文。纸质合成一册时默认只取通用正副本要求，可单独编辑。保存方案或生成合册后，`out/volumes.json` 的 `coverMarks` 按 `V1`、`V2` 等卷号和 `merged` 分开存放。每格最多 80 字，清空即不印。`coverDefaults` 记录各格上次变化时的默认值，未手改的格子跟随新规则，已改或清空的格子保留。旧方案缺少标记时沿用既有分章归属和份数。读取分册页不会写文件。
- [assemble.py](../../bid/assemble.py) 只在对应纸质册的封面印标记。每册保留独立目录和页码域，不按份数复制 Word。电子版（合一）和兼容入口保持原封面。已确认终稿保持发布时的内容。
- 已移除生成封面的按钮和独立导出逻辑。`export-delivery` 和 `exportDelivery` 均拒绝 `covers`。[Host 文件路由](../bidflow/host/files.js) 和 [合册清单](../../bid/delivery.py) 排除旧 `封面.docx`，旧文件保留在原目录，无法通过输出文件预览或下载。封套标签沿用原有内容和份数，上海银行默认仍为 15 页。

### 测试与构建

全部测试在临时工作区副本中运行，`BIDFLOW_PROJECTS`、`BIDFLOW_LIBRARY`、`BIDFLOW_WIKI`、`BIDFLOW_PENDING` 和 `BIDFLOW_EVAL` 均指向副本。共 107 项通过。开工前后逐文件核对真实 `projects/`、`library/` 的路径和 SHA-256，均为 2,464 个文件，差异为零。

| 目录与命令 | 结果 |
| --- | --- |
| 副本根目录 `.venv/bin/python -m unittest discover -s tests` | 72 项通过，51.792 秒 |
| 副本 `plugin/bidflow` 下 `node --test test/host.test.mjs` | 22 项通过，0 跳过，66.373 秒 |
| 副本 `plugin/bidflow` 下 `node --test test/client.test.mjs` | 13 项通过，0 跳过，10.795 秒 |
| 工作区 `plugin/preview` 下 `npm run build` | 通过，[client.js](../bidflow/client.js) 为 13,790,065 字节，与测试所用文件逐字节一致 |

另用上海银行副本经 CLI 提交并采纳知识页修改，重新生成草稿，回读首个分节符前的文字与目录域。商务册保留手填值，技术册采用新默认值，电子版无纸质标记。前端验证覆盖静态渲染、输入、切换和保存回调。未启动 DSH，未在 Word 或 WPS 中实测打印分页。

## fix2

2026-12-14 · [任务书](P3-5-fix2-unhandled-groups.md) · ⑥ 提交前提示未处理的缺件组，确认后在 Word 对应章标题上加批注。

### 判定与改动

- [review.py](../../bid/review.py) 的 `is_unhandled` 统一判定。优先取 `action.method`，没有人工选择时取组的默认 `method`。有效方式既非“让 AI 回写”也非“留空并批注”，且 `action.provided` 不为真时，计入未处理。未上传的证件、未选的业绩和“随人员一起补”都在内，⑤ 填人员信息不会附上证件复印件。
- [delivery.py](../../bid/delivery.py) 在 `review` 中按页面组顺序返回未处理组的 id 数组 `unhandled`。Host 沿用现有透传。核对过同一副本的 CLI 和 Host 返回，两者一致。
- [engine.py](../../bid/engine.py) 在关口 ⑥ 确认且归组校验通过后，在项目锁内重新判定。与手动处理共用保存逻辑，一次将未处理组写为 `{"method": "留空并批注", "provided": false}`，存入 `out/review-actions.json`。逐组通过 `interpret.record` 将原值和新值追加到 `samples/human.jsonl`。已处理组保持原样，重复确认不重复写入，跳过审查不转换。回写、复审和合册沿用原有逻辑。
- [DeliveryPages.jsx](../preview/src/DeliveryPages.jsx) 和 [delivery-locale.js](../preview/src/delivery-locale.js) 让顶栏和页脚共用提交入口。若有未处理组，复用 ⑦ 的 `LibraryDialog` 列出缺件标题，超过 5 组时列前 5 组并注明“等 N 组”。取消只关弹窗，“仍然提交”只调用一次 `gate`，不逐组调用 `reviewAction`。没有未处理组时直接提交。已重新构建 [client.js](../bidflow/client.js)。

### 测试与验收

共 143 项通过。真实“上海银行”已确认终稿，旧回归在临时副本中恢复到占位核对 8/9，保留旧资料库测试需要的历史审查视图。首次运行缺少该视图、设计稿和样式文件，补齐副本后复跑通过。新增用例仅保留在本地忽略目录 `tests/`。

| 目录与命令 | 结果 |
| --- | --- |
| 副本根目录 `.venv/bin/python -m unittest discover -s tests` | 95 项通过，含 3 项新增引擎用例，覆盖五种方式、已补、人工覆盖默认值、跨章编号、跳过与幂等 |
| 副本 `plugin/bidflow` 下 `node --test test/host.test.mjs` | 29 项通过，0 跳过 |
| 副本 `plugin/bidflow` 下 `node --test test/client.test.mjs` | 16 项通过，0 跳过 |
| 副本根目录 `node --test tests/review-unhandled.test.mjs` | 3 项通过，验证顶栏、页脚、5 组和 7 组文案、取消、确认、直接提交、恢复暂停及跳过 |
| 工作区 `plugin/preview` 下 `npm run build` | 通过，`client.js` 为 13,809,109 字节，与测试文件逐字节一致 |

在“验收上海”副本中恢复到 ⑥，用 CLI 确认并重放已保存的回写和复审答案，推进到 ⑦ 发布终稿。原 6 组中的 R027、R060、R467、R418 共 4 组新增 4 条人工样本，复审仍只含 R041、R409。回读商务册与合一电子版的草稿和终稿，V1C06“供应商资格证明资料”标题上的缺件批注均从 0 条变为 4 条，逐组核对 14 个条目编号全部一致。原报价组仍按默认方式留空，技术册未混入这 4 条批注。

测试前后逐项比对真实 `projects/` 的 4,769 个文件和 `library/` 的 327 个文件，路径及 SHA-256 均无差异。未安装插件、未启动或重启 DSH、未提交 Git。弹窗通过构建产物的渲染和回调验证，Word 通过读取文档批注及其标题锚点验证，未在桌面端点测。

### 桌面验收（2026-12-14，DSH 0.3.0-rc.1）

- 副本“验收上海”在 ⑥：有未处理组时顶栏、页脚提交都弹提示；超过 5 组列前 5 组加“等 N 组”；取消不改动；处理一组后计数减少；仍然提交后未处理组变为“留空并批注”，商务册草稿 V1C06 标题上每组一条批注。用户亲自点测，全部正常。
- 工作区直接跑测试会因真实“上海银行”已到终稿而失败（`tests/` 复制真实项目并假设停在占位核对 8/9）；用开跑前备份的临时仓库复跑：Python 95、Host 29、Client 16、新增 3 项全部通过。
