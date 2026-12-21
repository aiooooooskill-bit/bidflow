# L5-fix2 验收记录

2026-12-21 · 基于 0.3.1。[任务书](L5-fix2.md) 原三项及追加的 2b 已完成，待审核。构造的双面身份证在反面标签和值分行时，10 项均通过核对，整份自动确认。另一组样例中，姓名、性别、民族、出生仅在模型读图中出现，四项都保留原值和页码，整份证件待确认。未勾选采纳时保存被拦截，人工采纳后可回读。

## 改动位置

| 位置 | 改动 |
| --- | --- |
| [recognition.py](../bidflow/engine/bid/recognition.py) 的 `extraction_pages`、`extract_task` | 有 A 的页同时提供系统识别 B 和模型读图 A。财务沿用封面和页首标题规则，仅当该页 B 为空或全是空白时才按 A 选页。保留原文件页码。 |
| [recognition.py](../bidflow/engine/bid/recognition.py) 的 `_value_line`、`check_row` 和 [intake.py](../bidflow/engine/bid/intake.py) 的 `_review_quote`、`review_save` | 双转写页先查 B 的摘句，再按字段核对方式逐行查 B 的值，最后查同页 A 的摘句。人工修正摘句和日期写法时也优先查 B。 |
| [LibraryReview.jsx](../preview/src/LibraryReview.jsx) 的 `quoteLocation`、`Reader` | 仅 A 命中时保留页码，传给预览的行框和搜索文字均为空。原图下方显示摘句和“系统识别未读到此处”。B 命中继续按行框高亮，文字层 PDF 继续按原文定位。 |
| [recognition.py](../bidflow/engine/bid/recognition.py) 的 `file_info`、[intake.py](../bidflow/engine/bid/intake.py) 的 `pending` 和 [credentials.py](../bidflow/engine/bid/credentials.py) 的 `id_card` | 复用 Pillow 校验图片时读取宽高。长边小于 1000 像素时，在对应文件上写入 `resolutionWarning`，照常接收原件。PDF 只校验页数。 |
| [LibraryDocuments.js](../preview/src/LibraryDocuments.js)、[LibraryReview.jsx](../preview/src/LibraryReview.jsx)、[Representatives.jsx](../preview/src/Representatives.jsx) | 在资质、财务、人员证件、法定代表人和授权代表身份证的状态旁显示黄字。人员身份证按面显示，代表身份证共用一个状态时区分正反面。待上传另一面时也能看到提示。 |
| [host/recognition.js](../bidflow/host/recognition.js)、[client.js](../bidflow/client.js) | 更新宿主注释，队列逻辑不变。重新构建客户端。 |

### 核对结果

| 摘句和字段值 | 结果 |
| --- | --- |
| B 命中 | 沿用原核对规则。需要两份转写交叉核对的字段若在 A 中找不到该值，仍提示“本地模型转写的同页未找到该值，请核对两份全文。” |
| B 无连续摘句，但同页某行含该值 | 将摘句替换为 B 的完整原行，继续按 B 的规则核对。分行本身不产生提示。 |
| B 找不到摘句和值，仅 A 命中摘句且支持字段值 | 保留值，写入“系统识别漏读这一处，请对照原图”，不自动确认。 |
| 两份均未命中 | 提示“摘句未在所引页找到，请核对原页。”，自动抽取时清空值。 |
| 有摘句但不支持字段值 | 沿用原值校验。仅 A 命中也不能绕过校验。 |

### 2b 分行后如何确定高亮位置

新增断言在改动前复现了误判。系统识别按“签发机关、有效期限、杭州市公安局示例分局、2019.06.18-2039.06.18”的顺序各占一行，核对结果仍保留了 A 的“签发机关 杭州市公安局示例分局”，并误报系统漏读。

改动后，签发机关摘句取 B 第 3 行，两个有效期字段均取第 4 行。日期按年月日核对，金额按原有单位换算规则核对，写回的摘句保留 B 的标点和单位。只查所引页，不跨页拼接。审计结论、合同形式和证明页码仍按摘句核验，避免把任意非空行或数字当成证明。无 A 的文字层 PDF 沿用原规则。2b 未改提示词。

## 提示词改前改后

以下用同一模拟页节选展示变化。改前只发送 B。

```text
【第1页】
住址样例住址
```

改后仅在选中的页面包含 A 时增加说明。有 A 的页分两段发送。

```text
同一页的“系统识别”和“模型读图”是两份不同的转写。摘句须照抄其中一份的原文，优先抄系统识别，不得拼接两份转写。
【第 1 页 · 系统识别】
住址样例住址
【第 1 页 · 模型读图】
姓名冒烟甲一
性别女
民族汉
出生1990年7月21日
住址样例住址
```

没有 A 的页仍使用原来的 `【第1页】` 和 B 正文。纯文字层 PDF 不增加上述说明。

## 定向验证

仅在本地 [test_library.py](../../tests/test_library.py) 的 `test_l4` 和 [client.test.mjs](../../tests/plugin/client.test.mjs) 的指定用例中补断言。两文件由 Git 忽略。自动化测试使用 `tests/.test-env/`，模拟身份证取自 `tests/fixtures/s1/待上传/` 的 P1 副本。识别阶段使用构造的分页数据和答案，没有调用模型或 Vision。

```sh
source tests/test-env.sh
export BIDFLOW_VISION="$TEST_ENV/tmp/disabled-vision"
uv run --project plugin/bidflow/engine --frozen --offline python -m unittest -v test_library.LibraryTests.test_l4
node plugin/preview/build.mjs
UV_OFFLINE=1 node --test --test-name-pattern='^资料库只显示库内素材与关联，不显示项目选用、审查缺件或团队岗位$' tests/plugin/client.test.mjs
```

Python 输出节选如下。

```text
extract_task 40 页 → [1, 3, 5, 17, 28, 31] extract_check 第 17 页通过
L5-fix2 文字层 PDF 保留原提示和页码，核对通过，已确认（自动）
L5-fix2 财务 B 为空时按 A 选中第 17 页，B 非空的第 18 页仍按 B 排除
L5-fix2 识别中 图片分辨率较低（300×204），识别可能不准，建议上传原图或扫描件 | 原件字节不变，长边 1000 和 PDF 无提示
reviewSave {"error": "请先勾选采纳。"}
L5-fix2 姓名、性别、民族、出生仅 A 命中，保留值并待确认，姓名和日期修正摘句后人工采纳成功
L5-fix2 2b 构造双面证件 10/10 自动确认，反面摘句 杭州市公安局示例分局 2019.06.18-2039.06.18
L5-fix2 2b 金额单位规整、同页限制、两份冲突和非直接取值字段通过
L5-fix2 双份一致自动确认，冲突沿用原提示，摘句无出处或不支持值时清空
Ran 1 test in 30.335s
OK
```

客户端用例检查了仅 A 命中、两份都命中、文字层 PDF 三种预览参数，以及四类上传入口的状态提示。

```text
已生成插件客户端（13,895,079 字节）。
✔ 资料库只显示库内素材与关联，不显示项目选用、审查缺件或团队岗位 (1136.844083ms)
ℹ tests 1
ℹ pass 1
ℹ fail 0
```

### 专用 DSH Web

复用工作目录为 `tests/.dsh-web/workspace/` 的 3080 实例，仅同步重建的客户端到该实例的插件副本。实例原有知识页的资料类型格式较旧，准备模拟记录时使用了当前出厂知识页的临时副本，未改实例知识页。用仓库引擎写入构造答案和行框后在浏览器打开核对页，未通过宿主发起识别。行框位置用于验证前端选中了对应的 B 行。验证后移除临时记录及原件。

```text
DSH Web 3080 PID 35290，浏览器收到的 client.js 与本次构建一致
状态旁 图片分辨率较低（300×204），识别可能不准，建议上传原图或扫描件
姓名仅 A 命中，摘句和提示可见，行框 0，报错 0
切回 B 命中的住址，行框 1，漏读提示消失，页面和接口异常 0
签发机关 杭州市公安局示例分局 高亮原行 1，位置 50% 漏读提示 0，报错 0
有效期自 2019.06.18-2039.06.18 高亮原行 1，位置 60% 漏读提示 0，报错 0
有效期至 2019.06.18-2039.06.18 高亮原行 1，位置 60% 漏读提示 0，报错 0
专用工作区临时样本已清理，授权代表索引与原来逐字节一致 true
```

源码通过 `git diff --check`。生成的 `client.js` 第 2140 行被标记为行尾空白，末尾 60 个字符与改前构建中的行尾一致，含行尾空白的总行数前后均为 278。保留构建器原始输出。

未放大上传图片，未读取真实资料，未改 `eval/`，未截图，未操作权限弹窗，未提交或发版。10/10 为构造数据的核对结果。未运行 `tests/l5fix2_probe.py`，原图和小图的真实模型对比留给 Claude 审核。
