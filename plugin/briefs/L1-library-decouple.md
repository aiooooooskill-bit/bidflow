# L1：企业资料库与项目解绑

工作目录 `/Users/ooo/Documents/AIwork/bidflow`。总方案见 `plugin/docs/LIBRARY-REDESIGN.md` 第一节。规则沿用 `plugin/briefs/P3-5-review-assemble-volumes.md`（含末尾 DSH 0.3.0 适配要求）。不改 `projects/`、`library/` 的真实数据，测试一律用副本（`tests/fixture_workspace.py`、`tests/fixture-workspace.mjs`）。界面文字和 NOTES 用简体中文。不保留兼容层，不加 fallback。

## 用户的决定

资料库只给用户维护素材用，页面上不展示任何与项目的关联。方向固定为：项目读资料库（③④⑤⑥ 照常取资料），资料库不读项目。推翻 2026-12-11 P3-6 中“模块表显示最近完成 ④ 的项目”和“人员页岗位卡”的决定。缺件提示只保留在项目 ⑥ 审查页。

## 要删的内容（只删不加）

| 位置 | 内容 |
|---|---|
| `bid/library_projects.py` | 整个文件删除。其中 `_team`、`_rows` 被 `bid/written_pages.py:11,107`（项目 ⑤ 补填的岗位识别）使用，属于项目侧逻辑：移进 `written_pages.py`，或放到项目侧的合适模块，行为不变。其余函数（`project_evidence`、`_missing`、`_review`、`_passed_pick`、`_pick_time` 等）删除。 |
| `bid/library_manage.py` | 删除 `from .library_projects import project_evidence`，`_snapshot()` 不再返回 `project`、`usage`、`team`、`missing`。 |
| `LibraryPages.js` 模块列表 | 删除“最近项目”一列（`current`、`uses`）；表头和列宽恢复成无项目时的 4 列 `[48, 16, 12, 24]`。 |
| `LibraryPages.js` 删除模块弹窗 | 删除 `libDeleteUsed`（“已被某某项目用过”）提示，只保留 `libDeleteModule`。 |
| `LibraryModule.js` 模块详情 | 删除“被哪些项目用过”卡片及“没有项目选用过此模块。” |
| `LibraryDocuments.js` 资质页 | 删除 `data.missing.docs` 的“审查缺 N 条”行。 |
| `LibraryRecords.js` 人员页 | 删除 `data.missing.people` 的提示和 `data.team` 岗位卡（`libTeam`）。 |
| `LibraryRecords.js` 业绩页 | 删除 `data.missing.cases` 的两处提示和 `contract` / `libContractRule`（“这三页是<项目>审查要求的”）。业绩扫描件的三个上传位置 `caseScans` 本批不动，L2 再改。 |
| `LibraryUI.js` | 删除 `MissingRefs` 组件（删除后没有使用方）。 |
| `library-locale.js`、`plugin/bidflow/locale/*.json` | 删除以上不再使用的文案：`libReviewCount`、`libTeam`、`libContractRule`、`libDeleteUsed`、“被哪些项目用过”、“没有项目选用过此模块。”等。逐条确认没有别处引用后再删。 |
| `library.css` | 删除只为上述元素服务的样式（如 `bf-lib-missing-*`）。 |
| `library/README.md` 说明文字 | 不改（真实数据目录）。 |

另外检查 `plugin/bidflow/host/` 和 `bid/cli.py` 是否透传了这些字段或注册了相关命令，有就一并删除。删除后在全仓库搜索 `project_evidence`、`library_projects`、`data.usage`、`data.missing`、`data.team`、`data.project`（只看资料库页面）、`MissingRefs`，应为零命中（项目侧同名字段除外，要逐个确认）。

## 不要动的内容

- 资料库内部的关联保留：人员 ↔ 业绩（`关联业绩` / `参与人员`）、业绩 ↔ 典型项目案例模块。
- 项目侧照常读资料库：④ `pick.py`、⑤ `written_pages.py`、⑥ `review.py`、`delivery.py`。
- 资料库预览用的会话“bidflow · 资料库”（`.bidflow/library-session.json`）只用于授权，不算项目关联，保留。
- 页首说明 `LibraryPages.js:11-15`：保持“投标人自己的素材，所有项目共用……”，不改。

## 测试

- 删除 `tests/test_library.py` 中的 `test_project_evidence_legacy_review_teams_and_archive`；`_team` 的用例如果有，跟着迁到 ⑤ 补填的测试里。
- 新增断言：`bin/bid` 和 Host 的资料库快照返回值不含 `project`、`usage`、`team`、`missing` 键；即使 `projects/` 中有已完成 ④ 和 ⑥ 的项目，资料库快照也和 `projects/` 为空时相同（用夹具构造这两种情况对比）。
- `plugin/bidflow/test/client.test.mjs:883` 断言里的“被哪些项目用过”改为断言它不出现；模块列表、资质、人员、业绩页的静态渲染不再出现任何项目名。
- ⑤ 补填的岗位识别（原 `_team`）回归：上海银行夹具的岗位列表和改动前一致。
- 依次运行：
  - 仓库根目录 `.venv/bin/python -m unittest discover -s tests`
  - `plugin/bidflow` 下 `node --test test/host.test.mjs`、`node --test test/client.test.mjs`
  - 仓库根目录 `node --test tests/review-unhandled.test.mjs`
  - `plugin/preview` 下 `npm run build`
- 测试前后对真实 `projects/`、`library/`、`wiki/`、`eval/` 做路径和 SHA-256 核对，结果必须一致。

## 交付

新建 `plugin/briefs/L1-NOTES.md`：删除清单（文件 / 函数 / 文案，各删了多少行）、`_team` 的去向、全仓库搜索结果、测试结果表。不安装插件、不重启 DSH、不提交 Git。
