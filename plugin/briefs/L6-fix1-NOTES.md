# L6-fix1 空白显示与读表图片

基于未提交的 L6 工作区完成[任务书](L6-fix1.md)。指定的 Python 和前端用例均通过。专用 DSH Web 的资产负债表上有 **7 个空白金额格**，均可留空显示。核对面板收起两份空读数和原因后，确认框上移 **55 px**。

## 资产负债表截图

复用 `tests/.dsh-web/` 的 3080 实例，使用工作区内的脱敏 PDF、行框及 L6 回放记录副本。为同时展示待核对和缺少系统读数，仅在临时副本里把「货币资金 · 期末数」的 `system` 设为 `null`。右下方保留模型读数和「原件看不清」。左侧「应收账款」等科目的上年年末数留空。原始回放记录和夹具未做此修改。

![资产负债表第 5 页，货币资金期末数已选中，右侧没有系统识别标签，左侧上年年末数含空白格](../../tests/.dsh-web/workspace/L6-fix1/finance-balance.png)

## 横线与空占位清单

| 位置 | 显示变化 |
| --- | --- |
| [FinanceReview.jsx](../preview/src/FinanceReview.jsx) · `AmountTable` | 原表与常用指标的空白金额格去掉「—」。空白格仍可选中核对，保留真实零值、负号和原表文本。空单位不显示括号。逐行核对原因先去空再去重，剩余原因用「 · 」连接。原因全空时没有空标签，待核对行仍标黄。 |
| [FinanceReview.jsx](../preview/src/FinanceReview.jsx) · `MainTables`、`financeStatus` | 旧记录或识别中无表时，「三张主表」列去掉「—」。只在展示的表之间加分隔符。已判定缺表的提示和补传操作保留。列表及详情标题中，待核对数为空或为零时收起计数及前面的「 · 」。 |
| [LibraryDocuments.js](../preview/src/LibraryDocuments.js) · 财务列表 | 年度、类型为空时去掉「待核对」占位和空年度链接，文件名和「查看详情」仍可进入详情。 |
| [FinanceReview.jsx](../preview/src/FinanceReview.jsx) · `TableBar`、`pageLabel` | 无页码时去掉空的「第 … 页」，无金额行时省去行数。只连接有内容的部分，整行为空就不渲染。无待核对且无金额行时不显示「全部一致」。保留有内容的状态、可选表启用入口、缺表提示与附注。 |
| [FinanceReview.jsx](../preview/src/FinanceReview.jsx) · `CellEditor` | 系统识别、模型读图、原因独立判断。去掉「未读到金额」「空白」及其对应空标签，两份读数均空时移除整行。标题只连接非空的科目和列名。确认输入框及人工标空操作保留。 |
| [FinanceReview.jsx](../preview/src/FinanceReview.jsx) · `Fields`、`Review` | 主体名为空时收起整句「所属主体」。没有校验项时收起「勾稽校验」整行。 |
| [library.css](../preview/src/library.css) · 报表条、金额格 | 报表卡片按内容高度顶部对齐，短卡片不被拉高。空白金额按钮保留一行高的可点击区域，没有可见边框或占位字符。 |
| [LibraryPages.js](../preview/src/LibraryPages.js) · 花名册 Excel 导入、公司档案 Word 导入、方案模块侧栏 | 花名册没有同名人员时「操作」列、Word 导入缺少「现值」时均去掉「—」。花名册主体名为空时隐藏说明。方案模块侧栏没有可列出的财务年度时隐藏年度说明。 |

上述改动只影响显示。固定字段中的持有单位核对规则、金额保存、人工确认和常用指标的「原表无金额」提示沿用 L6。

## 读表图片与构建

- [recognition.py](../bidflow/engine/bid/recognition.py) 的 `statement_task` 对图片和 PDF 统一调用 `_page_data(path, number, text_first=False)`。图片由已有的 `ImageOps.exif_transpose` 转正并转 RGB，和 PDF 渲染页一样编码为 JPEG。任务的 `mediaType` 固定为 `image/jpeg`，删除 `mimetypes` 和按扩展名猜格式的分支。宿主参数、提示词和任务上限未改。
- 重建 [client.js](../bidflow/client.js)。手写源码空白检查通过。对比 HEAD，`git diff --check` 在构建产物中报告 4 处行尾空白，HEAD 与本次生成文件全文件各有 278 行带行尾空白，保留构建输出原样。

## 验证与输出

测试直接改在本地原文件 [test_library.py](../../tests/test_library.py) 和 [client.test.mjs](../../tests/plugin/client.test.mjs)。自动化测试使用 `tests/.test-env/`。只运行 `test_l4` 和指定的一条前端用例，未调用模型或 Vision，未构造 HEIC。

```sh
source tests/test-env.sh
export UV_OFFLINE=1 BIDFLOW_VISION="$TEST_ENV/tmp/disabled-vision"
uv run --project plugin/bidflow/engine --frozen --offline python -u -m unittest -v test_library.LibraryTests.test_l4
node plugin/preview/build.mjs
node --test --test-name-pattern='^资料库只显示库内素材与关联，不显示项目选用、审查缺件或团队岗位$' tests/plugin/client.test.mjs
```

### 引擎

PNG 经补传流程出题，JPEG 使用 EXIF 方向 6。两例都检查任务媒体类型、解码后的实际格式、尺寸及输出不再带待执行的旋转。摘录自 [python.log](../../tests/.test-env/L6-fix1/python.log)。

```text
L6 24 页 B，读表任务仅 5/6/7/8，均 8192，固定字段页 1–8，可选表已存
L6-fix1 EXIF 6 JPEG 80×40 → image/jpeg 40×80，方向已转正
L6-fix1 PNG → image/jpeg，解码为 JPEG，尺寸不变 (1240, 1754)
ok

----------------------------------------------------------------------
Ran 1 test in 33.225s

OK
```

### 前端

断言空白金额格文本为 `''`、`0.00` 正常显示、页面无「—」，并检查两份读数同时存在、只有一份或都为空时的标签和行结构。另覆盖旧记录、空主体、空单位、零待核对数和空勾稽校验。见[构建日志](../../tests/.test-env/L6-fix1/build.log)和[前端日志](../../tests/.test-env/L6-fix1/client.log)。

```text
已生成插件客户端（13,908,906 字节）。
✔ 资料库只显示库内素材与关联，不显示项目选用、审查缺件或团队岗位 (1136.044917ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1275.1655
```

### 专用 DSH Web

浏览器实测确认值输入框相对于核对面板顶部的距离。对照「货币资金 · 期末数」与「应收账款 · 上年年末数」，由 95 px 缩至 40 px。见 [Web 日志](../../tests/.dsh-web/workspace/L6-fix1/web.log)。

```text
DSH Web 3080 PID 35290 客户端与本次构建一致
旧记录三张主表列文本为空
资产负债表空白金额格 7 个，页面无横线占位。应收账款上年年末数可选，面板只保留标题和确认操作
货币资金期末数系统读数为空，仅显示模型读图与原件看不清。确认框距面板顶部 95 px，读数和原因全空时 40 px
截图 finance-balance.png，无浏览器错误或权限弹窗操作
测试实例的插件、知识页和财务索引已逐字节复核恢复，临时样本已移除
```

日志和截图仅保留在本地 `tests/`。未改 `eval/`，未操作权限弹窗，未暂存、提交或发版。等待审核。
