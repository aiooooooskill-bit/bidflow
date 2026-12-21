# L5-fix1 验收记录

2026-12-21 · [任务书](L5-fix1.md) 四项已完成，基于 0.3.0，待审核。已在专用 DSH Web 实例实点授权代表空白正面框，[截图](../../tests/fixtures/l5/web/fix1-click.png)可见 macOS 文件选择窗口和下方的正反面虚线框。未选择文件，未调用模型。

## 上传和预览

- [Representatives.jsx](../preview/src/Representatives.jsx) 中，法定代表人和授权代表的空框与“上传”共用同一回调。两个原生按钮的可访问名称为“上传身份证正面”“上传身份证反面”。鼠标点击、Enter、空格都可选文件，拖入高亮，移出或放下后恢复。
- [LibraryPages.js](../preview/src/LibraryPages.js) 的 `choose` 把选择和拖入交给同一单文件处理函数。两者共用 `scanAccept` 和格式校验，一次只接收一份。引擎继续校验身份证 PDF 只有一页。已有原件时，`Thumbnail` 打开对应原件预览，“替换”单独选文件。
- [LibraryReview.jsx](../preview/src/LibraryReview.jsx) 的 `MultiUpload` 在业绩上传区使用同一个 `UploadButton`。整个虚线框是一个按钮，“选择文件”是框内文字，隐藏的多选输入框在按钮外。点空白、说明文字或“选择文件”都打开 PDF 多选。

## 栏位与规则

唯一的预期类型表是 [credentials.py](../bidflow/engine/bid/credentials.py) 的 `UPLOAD_TYPES`。代表身份证、人员扫描件和证书行都经过 `expected_types`。[资料类型.md](../bidflow/defaults/wiki/组织/资料类型.md) 已删除第四列并追加变更记录。`recognition.rules` 不再解析或返回 `slots`。

| 上传栏位 | 预期类型 |
| --- | --- |
| 身份证正面、身份证反面 | 身份证件 |
| 学历证书 | 学历 / 学位证书 |
| 职称证书 | 专业技术资格证书 |
| 社保证明 | 个人社保证明 |
| 证书行 | 专业技术资格证书、职业资格证书 |

[recognition.py](../bidflow/engine/bid/recognition.py) 的 `CODE_FIELDS` 按类别和适用类型核对代码读取的字段名。“必有 / 有则取”仍决定各字段的值能否留空。业绩还要求有证明页定义，具体页名从知识页读取。

| 适用范围 | 依赖字段 |
| --- | --- |
| 人员证件通用 | 持证人、有效期至 |
| 身份证件 | 姓名、性别、民族、出生、住址、公民身份号码、签发机关、有效期自，另含通用字段 |
| 学历 / 学位证书 | 学历、毕业学校、专业、毕业日期 |
| 专业技术资格证书 | 资格名称、级别、证书编号 |
| 职业资格证书 | 证书名称、等级、证书编号 |
| 资质通用 | 持有单位、有效期至 |
| 信用查询截图 | 查询日期 |
| 营业执照 | 投标人名称、统一社会信用代码、类型、法定代表人、注册资本、成立日期、营业期限、住所、经营范围 |
| 开户许可证 / 基本存款账户信息 | 户名、账号、开户银行 |
| 财务 | 年度、是否审计报告、持有单位 |
| 业绩 | 项目名称、合同编号、甲方全称、合同金额、签订日期、服务期开始、服务期结束、合同内容 |

缺少依赖字段时，CLI 和宿主都返回以下原文。缺少栏位引用的人员证件类型时，提示中的目标页为「组织/资料类型」。

> 出厂知识页有更新尚未合入，请到知识页“待合入”合入「组织/资料锚点」。

## 启动同步和发版步骤

[host/projects.js](../bidflow/host/projects.js) 的 `createEngine` 在 `prepareData` 后启动一次 `bid wiki syncDefaults --json`，首个业务命令等同步结束。同步异常会留下警告，打开知识页时仍会重试。[wiki_review.py](../bidflow/engine/bid/wiki_review.py) 在 wiki 写锁内按页面路径和正文摘要判定。

1. 旧出厂正文自动原子替换，保留本地页首及额外变更记录。每页向 `log.md` 追加一条出厂更新，写日志失败时还原该页。已是当前正文的页面不重复记日志。两种情况均清理同页旧出厂提议。
2. 自改正文保持原样，出厂更新进入“待合入”。缺页沿用创建提议。`.bidflow/wiki-defaults.json` 只用来去重提议，旧版即使已记录新版摘要，也会检查实际正文。
3. [生成脚本](../../market/build-wiki-history.py) 读取所有 `v*` 标签及工作区的出厂知识页，复用引擎的页首、变更记录分割和 SHA-256 摘要算法。[wiki-history.json](../bidflow/defaults/wiki-history.json) 按不带扩展名的页面路径保存去重摘要列表。[wiki-versions.json](../bidflow/defaults/wiki-versions.json) 仅为旧正文补记最后一次匹配的标签版本，供日志使用。多版正文相同时只能确定最后匹配的版本，无法从正文推断用户实际安装过哪一版。

审核后发版时，在包含完整标签的仓库中定稿出厂页、确定插件版本，从仓库根目录运行以下命令。核对并将两份 JSON 与插件改动一同纳入版本提交，再打标签、按原流程生成市场索引。插件 `files` 已包含 `defaults`。本次没有改版本、打标签或生成市场索引。

```sh
uv run --project plugin/bidflow/engine --frozen python market/build-wiki-history.py
```

## 定向验证

只修改现有本地用例和浏览器脚本，测试及截图均由 Git 忽略。自动化用例的可写数据位于 `tests/.test-env/`。在仓库根目录执行。

```sh
source tests/test-env.sh
uv run --project plugin/bidflow/engine --frozen python market/build-wiki-history.py
uv run --project plugin/bidflow/engine --frozen python -m unittest -v test_library.LibraryTests.test_l4
node plugin/preview/build.mjs
node --test --test-name-pattern='^资料库只显示库内素材与关联，不显示项目选用、审查缺件或团队岗位$' tests/plugin/client.test.mjs
```

[test_l4](../../tests/test_library.py) 用 `git show` 取 0.2.0 的两页，在无记录的副本里直接启动宿主引擎。首次同步后两页与当前出厂文件逐字节一致。另测手改正文、旧摘要记录与遗留提议、保留本地页首和变更记录、缺少字段或类型。识别用例使用本地样例答案。版本号仍为 0.3.0，所以此次日志的目标版本是 0.3.0。

```text
5 个标签 + 工作区，33 页，37 份正文摘要
wiki-history v0.1.0 / v0.2.0 / v0.3.0 全部出厂页摘要通过
启动同步（无本地记录） 出厂更新：组织/资料类型（0.2.0 → 0.3.0） 出厂更新：组织/资料锚点（0.2.0 → 0.3.0） | 待合入 0，重复打开无新增日志
同步后正反面分开上传 → 识别任务 → 样例答案自动确认
representativeSave {"error": "出厂知识页有更新尚未合入，请到知识页“待合入”合入「组织/资料锚点」。"}
Ran 1 test in 28.561s
OK
```

两份清单重复生成后文件摘要一致。[客户端用例](../../tests/plugin/client.test.mjs) 断言空框是按钮，触发对应文件输入框，拖入 PNG 和 PDF 送至正确栏位，错误格式和多文件被拦截，点缩略图只预览，业绩框打开 PDF 多选。

```text
已生成插件客户端（13,894,586 字节）。
✔ 资料库只显示库内素材与关联，不显示项目选用、审查缺件或团队岗位 (1113.479875ms)
ℹ tests 1
ℹ pass 1
ℹ fail 0
```

## 专用 DSH Web 实测

先用 `lsof` 确认默认端口 `127.0.0.1:3080` 的 PID 35290 工作目录为 `tests/.dsh-web/workspace/`，复用原进程。仅把重建的 `client.js` 同步到该实例的插件副本，[浏览器脚本](../../tests/plugin/l4-web.mjs) 校验了实际响应与构建一致。使用 `--l5 --fix1` 核对文件选择事件、拖入和移出高亮、带水印原件预览。加 `--native` 后在有窗口的 Chrome 实点正面框内距左上角 24 × 22 像素的空白处，拍下[系统选文件窗口](../../tests/fixtures/l5/web/fix1-click.png)。测试目录仅使用工作区示例，未操作权限弹窗。

```text
DSH Web 3080 PID 35290 构建一致
正面空白处 filechooser .png,.jpg,.jpeg,.gif,.bmp,.pdf multiple false
正面 Enter filechooser .png,.jpg,.jpeg,.gif,.bmp,.pdf multiple false
反面 Space filechooser .png,.jpg,.jpeg,.gif,.bmp,.pdf multiple false
业绩空白处 filechooser .pdf multiple true
业绩文字 filechooser .pdf multiple true
业绩选择文件 filechooser .pdf multiple true
正面 预览已显示原件与水印
反面 预览已显示原件与水印
替换正面 filechooser .png,.jpg,.jpeg,.gif,.bmp,.pdf multiple false
[]
```

页面异常与 bidflow 接口 HTTP 错误均为空。源码差异通过 `git diff --check`。生成的 `client.js` 有 4 行提示行尾空白，4 行末尾 40 字节均能在原构建中找到，含尾空白的总行数前后均为 278。保留构建器原始输出。安装版升级和真实识别留待审核发版后实测。
