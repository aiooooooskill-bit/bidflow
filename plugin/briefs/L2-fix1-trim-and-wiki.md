# L2-fix1：删除业务类型、wiki 规则页定稿（只删减和定稿，不加界面）

工作目录 `/Users/ooo/Documents/AIwork/bidflow`。背景见 `plugin/docs/LIBRARY-REDESIGN.md`“已定”一节和 `plugin/briefs/L2-NOTES.md`。硬性约束沿用 `L2-library-fulltext.md`：不得读取或使用 `/Users/ooo/Documents/售前/合同/`；不改 `projects/`、`library/`、`wiki/`、`eval/` 的真实数据；测试只留在本地 `tests/`；不安装插件、不重启 DSH、不提交 Git。不保留兼容层，不写迁移。

按 AGENTS.md“先删减，再添加”，本批只做删减和规则定稿，不新增界面，所以不出确认页。资料绑定投标主体是新增功能，另见 `L2-fix2-subject-binding.md`，本批之后再做。

## A. 删除“业务类型”字段

用户认可的理由：招标对业绩的要求只有字面关键字（要回合同全文找）和语义描述（要看合同内容），从不按我们的分类；5 个真实项目台账中“项目类型”出现 0 次。

- 不发布 `plugin/docs/L2-wiki/组织/业绩类型.md`，直接删除该文件。
- `资料锚点.md` 删掉“业绩 | 业务类型”一行。
- `bid/recognition.py`：删除业绩类型表的读取、提示和校验（`business`、“业务类型不在业绩类型表内”）。
- `LibraryCases.jsx`：删除类型筛选下拉，保留年份筛选和搜索。
- `WrittenPages.js`：⑤ 选业绩弹窗原显示业务类型处改为显示合同内容；别名表中“项目类型”改为映射到“合同内容”，不调用模型。
- 17 号确认页和 `LIBRARY-REDESIGN.md` 中“业务类型”的描述同步删除。
- 全仓库搜索“业务类型”“业绩类型”，除变更记录和 NOTES 外应为零。

## B. wiki 规则页定稿（`plugin/docs/L2-wiki/组织/`）

每项改动都有真实台账依据（5 个项目台账中的出现次数），不加没有依据的条目：

| 页面 | 改动 | 依据 |
|---|---|---|
| `资料类型.md` | 人员证件补“身份证件”“学历 / 学位证书”“个人社保证明” | 身份证 77 次，学历 / 学位 14 次；旧版人员证件栏位即有这三项 |
| `资料类型.md` | “信用中国查询证明”改为“信用查询截图”，提示词列全：信用中国、中国政府采购网、中国执行信息公开网、中国裁判文书网、国家企业信用信息公示系统 | 裁判文书网 18 次，公示系统 20 次；`library/资质/` 已有政府采购网、执行信息公开网截图 |
| `资料类型.md` | 资质补“等保备案证明”“开户许可证 / 基本存款账户信息” | 各 3 次 |
| `资料锚点.md` | 信用查询截图增加“查询日期”锚点（日期） | 招标常要求“截止前 N 日内查询” |
| 两页 | 末尾补“## 变更记录” | wiki 约定 |

发布到真实 `wiki/组织/` 由 Claude 在用户确认后进行，本批不写真实 wiki。

## 测试

- 识别：业绩不再要求业务类型；第一段的 12 份测试合同回放后，固定字段（去掉业务类型）仍全对。
- ⑤：业绩表“项目类型”列填入合同内容；列表和弹窗无类型相关元素。
- wiki：两页在测试副本中被 `library` 步骤加载；信用查询截图能识别出查询日期；类型表新增项能被选中。
- 依次运行：仓库根目录 `.venv/bin/python -m unittest discover -s tests`；`plugin/bidflow` 下 `node --test test/host.test.mjs`、`node --test test/client.test.mjs`；仓库根目录 `node --test tests/review-unhandled.test.mjs`；`plugin/preview` 下 `npm run build`。
- 测试前后对真实 `projects/`、`library/`、`wiki/`、`eval/` 做路径和 SHA-256 核对。

## 交付

新建 `plugin/briefs/L2-fix1-NOTES.md`：删除清单、wiki 两页终稿、全仓库搜索结果、测试结果。
