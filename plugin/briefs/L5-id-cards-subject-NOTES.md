# L5 身份证与主体档案审核记录

2026-12-21 · 对照 [任务书](L5-id-cards-subject.md) 和在 Claude App 中查看的[核准原型](https://claude.ai/artifact/HTEpNkPdb51q91SrZnhYpf) ①④⑥⑧⑨。已完成一至五节，重建客户端，指定的两条用例均通过。[14 张 DSH Web 截图](../../tests/fixtures/l5/web/)仅保存在本地。

## 改动位置

| 位置 | 改动 |
| --- | --- |
| `plugin/preview/src/Representatives.jsx`、`LibraryRecords.js`、`LibraryUI.js`、`library-locale.js` | 法定代表人、授权代表和人员复用正反面入口。每面限一张图片或单页 PDF，可分别替换、删除。选合图时隐藏反面，已有反面时先确认移除。人员沿用保存人员时提交，代表选完文件即提交。 |
| `plugin/preview/src/LibraryReview.jsx`、`library.css` | 出处按面显示并附摘句，双图同时显示，选中字段后在对应水印图上高亮。合图只显示一张。核对资料加载完成后才允许点击出处，避免初始定位覆盖用户选择。号码校验单独显示，保留改值、采纳、重新核对、保存确认。 |
| `plugin/preview/src/ProfilePage.jsx`、`LibraryPages.js` | 新增主体打开空白档案，取消丢弃本地输入。保存后才显示银行和法定代表人。常用字段按缺项显示快捷按钮，支持自定义。手填字段和“组织机构”可整项删除，复用 L4 确认框。营业执照九项只可编辑。 |
| `plugin/bidflow/host/library.js`、`engine/bid/library_manage.py`、`credentials.py` | 开放 `subjectCreate`，校验名称必填和重名，档案写入 `投标主体/`。共用字段校验和保存逻辑，保留营业执照、开户证明同义名拦截。删除字段同时移除 Markdown 行或整个小节。 |
| `plugin/bidflow/engine/bid/credentials.py`、`intake.py` | `subjectAdd` 保存手填值，建档必须经过核对确认。识别只补空位，名称冲突默认保留手填，可明确勾选改用执照名称。已有主体换照仍逐项勾选。身份证按正反顺序组成一个识别单元，未齐不发任务。换面、删面使版本和整份结果失效，只移除被替换或删除的原件与其全文。 |
| `plugin/bidflow/engine/bid/recognition.py`、`credentials.py`、`intake.py` | 增加双页及合图提示、出处页检查、长期有效和号码校验。删除 `id_details` 与“无法推算”提示。人员性别和出生年月只补空位，原先已填的人员资料保留。代表性别取确认值，按出生和投标日期算周岁，无投标日期时按当天。 |
| `plugin/bidflow/engine/bid/binding.py`、`originals.py`、`intake.py` | 两个栏位关联同一份身份证，原件按面定位。项目补填候选不携带扫描件和识别全文，项目资料摘要排除身份证的民族、住址、签发机关。 |
| `plugin/bidflow/defaults/wiki/组织/`、`plugin/bidflow/client.js` | 更新两份出厂规则及变更记录，重新构建客户端。无旧上传接口、字段兼容分支或迁移脚本。 |

## ⑧ 识别规则对照

[资料锚点.md](../bidflow/defaults/wiki/组织/资料锚点.md) 保留两项人员证件通用行，身份证件专用行从两项增至八项，第四列均为“身份证件”。[资料类型.md](../bidflow/defaults/wiki/组织/资料类型.md) 将单个“身份证（正反面）”栏位改成“身份证正面、身份证反面”，识别类型仍为“身份证件”。

| 字段 | L4 | L5 核对方式 | 身份证出处 | 要求 |
| --- | --- | --- | --- | --- |
| 持证人 | 通用行 | 原文 | 正面，与姓名同处 | 必有 |
| 姓名 | 专用行 | 原文 | 正面 | 必有 |
| 性别 | 按号码推算 | 原文 | 正面 | 必有 |
| 民族 | 无 | 原文 | 正面 | 有则取 |
| 出生 | 按号码推算 | 日期 | 正面 | 必有 |
| 住址 | 无 | 原文 | 正面 | 有则取 |
| 公民身份号码 | 专用行 | 原文 | 正面 | 必有 |
| 签发机关 | 无 | 原文 | 反面 | 有则取 |
| 有效期自 | 无 | 日期 | 反面 | 有则取 |
| 有效期至 | 通用行 | 日期，明示“长期”时照录 | 反面 | 有则取 |

先校验 18 位号码的格式和校验位。失败时号码标“身份证号校验未通过”。通过后仅比对图上的性别和出生，对不一致的字段标“与身份证号不一致，请核对”。这些情况均停在待确认，不用号码补值。反面先上传仍排在第 2 页，合图的两面均引用第 1 页。

## 定向验证

仅在现有 [test_l4](../../tests/test_library.py) 和 [客户端用例](../../tests/plugin/client.test.mjs) 内补断言。非浏览器测试使用 `tests/.test-env/`，下列命令在仓库根目录执行。

```sh
source tests/test-env.sh
uv run --project plugin/bidflow/engine --frozen python -m unittest -v test_library.LibraryTests.test_l4
node plugin/preview/build.mjs
node --test --test-name-pattern='^资料库只显示库内素材与关联，不显示项目选用、审查缺件或团队岗位$' tests/plugin/client.test.mjs
```

最后一次输出摘录

```text
subjectCreate 必填/同名拦截，删除常用、自定义、组织机构并重新添加 OK | subjectAdd 确认前不建档，手填优先，取消无残留
project_profile {'法定代表人性别': '男', '法定代表人年龄': '47', '授权代表性别': '女', '授权代表年龄': '35'}
生日当天 48 岁，投标日期留空按当天计算通过
反面先传不入队，正反页序、替换重置、旧版本拦截、单面删除、长期有效、号码校验与人工采纳后的性别年龄通过
Ran 1 test in 32.619s
OK
已生成插件客户端（13,893,631 字节）。
✔ 资料库只显示库内素材与关联，不显示项目选用、审查缺件或团队岗位 (1325.355083ms)
ℹ tests 1
ℹ pass 1
ℹ fail 0
```

回放另核实了缺面不能手动重试、多页 PDF 被拒、两面完整且校验通过后自动确认、手动采纳与号码不同的识别值后按采纳值输出性别和年龄。建档覆盖默认保留手填名、明确采用执照名、执照漏读名称时保留手填名、取消草稿后无原件和索引残留。

## DSH Web 与原型逐页对照

先检查并复用原有的 `127.0.0.1:3080` 专用实例。经授权同步本次改动到 `tests/.dsh-web/profiles/web/node_modules/bidflow-dsh/`。初次浏览器保存返回“未知的资料库操作”，核实宿主仍缓存旧命令表后，按授权在原端口重载一次。重载后浏览器提交同名主体收到“资料库已有同名主体，请在该主体下换照。”页面实际加载的客户端与本次构建一致。两组截图脚本记录的页面异常和接口 HTTP 错误均为 `[]`。

| 原型 | 专用实例截图 | 对照结果 |
| --- | --- | --- |
| ① 公司档案 · 新增 | [空白档案](../../tests/fixtures/l5/web/01-new.png) · [重名拦截](../../tests/fixtures/l5/web/01-duplicate.png) · [执照名称冲突](../../tests/fixtures/l5/web/01-license-name.png) | 左侧“新主体（未保存）”，右侧九个输入框、必填名称、上传执照、空手填区和取消／保存。添加通讯地址后对应快捷按钮消失。核对页同时列出手填名和执照名。 |
| ① 公司档案 · 已保存 | [档案全页](../../tests/fixtures/l5/web/01-profile.png) · [删除字段](../../tests/fixtures/l5/web/01-delete.png) · [法定代表人](../../tests/fixtures/l5/web/01-legal.png) | 手填字段逐行编辑和删除，“组织机构”确认框明确字段名和值一起删除。法定代表人有双面缩略图、合图勾选和识别值，号码掩码显示。 |
| ④ 人员 | [人员资料](../../tests/fixtures/l5/web/04-people.png) | 正面和反面各占一行，各自可替换、删除，进入同一份核对结果。性别、出生年月遵循任务书和原型 ⑧ 的图上取值规则。 |
| ⑥ 授权代表 | [已确认](../../tests/fixtures/l5/web/06-agent.png) · [只上传反面](../../tests/fixtures/l5/web/06-waiting.png) · [合图入口](../../tests/fixtures/l5/web/06-combined.png) | 左侧可搜索代表，右侧双面卡片、识别值及手填联系方式。缺正面时显示“待上传正面”，无重试识别入口。勾选合图后只显示正面栏。 |
| ⑨ 身份证核对 | [正面住址](../../tests/fixtures/l5/web/09-front.png) · [反面签发机关](../../tests/fixtures/l5/web/09-back.png) · [性别不一致](../../tests/fixtures/l5/web/09-mismatch.png) · [合图长期有效](../../tests/fixtures/l5/web/09-combined.png) | 左侧出处和摘句，右侧双水印原图。切换出处后仅目标图高亮。合图点击“反面”高亮同一张图中的签发机关。号码一致显示绿字，修改性别后显示对应原因，未勾选采纳不能保存。 |

代表资料将有效期合成一行，核对页分开编辑起止值以支持“长期”。持证人和姓名相同且无异常时只显示姓名。双图示例故意让两份构造的住址转写差一位，用来展示已人工确认的原文差异，号码校验独立显示。性别冲突截图只做页面预核对，未写回该修改。

截图使用原有 [演示数据脚本](../../tests/plugin/l4-web-data.py) 和 [浏览器脚本](../../tests/plugin/l4-web.mjs) 的 `--l5` 分支。只在专用 `workspace/` 中放置示例数据，保留“L5 示例数据科技有限公司”及相关示例供复核，已清理额外截图使用的建档草稿和两条临时代表记录。没有调用模型或跑全流程，真实身份证识别效果留待用户自测。

源码的 `git diff --check` 通过。生成的 `client.js` 有 4 处行尾空白提示，行尾片段均能在原构建中找到，含尾空白的总行数前后均为 278。保留构建器输出。测试和截图由 Git 忽略，未暂存或提交。
