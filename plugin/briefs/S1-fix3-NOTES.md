# S1-fix3　补件重选入口、证件顺序、岗位标签

2026-12-16 · [任务书](S1-fix3-review-reselect.md) · [上轮验收](S1-fix2-NOTES.md) · [本地证据目录](../../tests/fixtures/s1/fix3/)

**代码、构建和全部本地测试通过。桌面验证在第 1 步阻塞。** 重启 DSH 后，确认既有项目不能在⑦修改关口，界面也无法复制带有已选补件的项目。按用户决定保持原范围，停在“冒烟·模拟”的⑦待确认。未增加设置入口，未新建项目，未替换 P1，未重跑或确认终稿。现有草稿仍是 fix2 的产物。

## 改动

| 项目 | 实现 |
| --- | --- |
| 从⑦重选 | [⑥审查页及⑦终稿页](../preview/src/DeliveryPages.jsx)共用“回到⑥重新选择补件”入口。项目在⑦且有⑥暂停补件时显示，取消对人工关口列表的限制。仅④暂停时不显示。专用[重跑弹窗](../preview/src/client-main.js)固定为“不满足回写”，提示会保留归组和补件。普通菜单仍可自由选择步骤。 |
| 一次性停留 | [插件入口](../bidflow/index.js)、[工作流](../bidflow/host/workflow.js)、[引擎调用](../bidflow/host/projects.js)、[命令行](../../bid/cli.py)传递重选标记。Host 与[重跑逻辑](../../bid/rerun.py)校验当前在⑦且目标为回写。重选时清除旧⑥决定，在项目状态记录 `review_reselect`。[引擎](../../bid/engine.py)在调度、状态查询和保存补件时均将⑥认作当前关口，确认或跳过即清除标记。另一次普通重跑也会清除标记。普通回写仍按原关口设置执行。未写入 `meta.gates`，未改新建页、关口说明。 |
| 证件顺序 | [binding.person_documents](../../bid/binding.py)先按人员页的固定扫描件栏位排列，身份证排首位，再按档案的证书列表排列。弹窗和摘要都沿用返回的顺序。[保存及插图](../../bid/review.py)按同一顺序筛选所选文件，忽略勾选先后。即使既有记录顺序相反或跨组汇总，也按人员页顺序输出。 |
| 岗位标签 | 仅改[弹窗显示](../preview/src/DeliveryPages.jsx)及[悬停样式](../preview/src/delivery.css)。按中英文逗号、顿号、分号或圆括号截取岗位名，超过 12 字保留前 12 字并加“…”；悬停标签或键盘聚焦摘要可见全文。保留原始 `roles` 和人员排序。 |

未新增依赖、配置字段、兼容层或迁移。已重建 [client.js](../bidflow/client.js)。未改 wiki 或提交 Git。

## 测试

| 执行内容 | 结果 | 证据 |
| --- | --- | --- |
| 根目录 `.venv/bin/python -m unittest discover -s tests` | 153/153，62.692 秒，含本轮 4 项 | [python.log](../../tests/fixtures/s1/fix3/python.log)、[专项结果](../../tests/fixtures/s1/fix3/target.log) |
| `plugin/bidflow` 下 `node --test test/host.test.mjs test/client.test.mjs` | 55/55，65.828 秒 | [node.log](../../tests/fixtures/s1/fix3/node.log) |
| 根目录 `node --test tests/s1fix1-host.test.mjs tests/review-unhandled.test.mjs` | 4/4，3.119 秒 | [extra.log](../../tests/fixtures/s1/fix3/extra.log) |
| `plugin/preview` 下 `npm run build` | 成功，13,855,678 字节 | [build.log](../../tests/fixtures/s1/fix3/build.log) |
| 另跑 `node --test tests/s1fix3-host.test.mjs` | 1/1，临时项目验证 Host 到引擎的重选与普通回写，拒绝重选到错误步骤 | [host-path.log](../../tests/fixtures/s1/fix3/host-path.log) |
| 另跑 `node tests/s1fix3-ui.mjs` | 构建后的客户端在本地 Chrome 验证两页入口、岗位名标点和截短、悬停全文、逆序勾选及摘要 | [ui.log](../../tests/fixtures/s1/fix3/ui.log)、[悬停](../../tests/fixtures/s1/fix3/hover.png)、[摘要](../../tests/fixtures/s1/fix3/react-saved.png) |

**改过的旧断言为 0。** 新增的 [Python 专项](../../tests/test_s1fix3.py)在临时项目把关口设为 `[4,5,7]`。换证后从⑦重选，领题与状态查询均停在⑥，原分组、补件及元信息文件逐字节不变。确认后回写继续，标记清除。普通菜单回写在有、无旧⑥确认记录时均不停。另测跳过、再次重跑、不同位置换证、逆序勾选以及已存反序记录的插图序列。上述结果仅覆盖本地测试，实际 DSH 验证范围见下表。

## 桌面验证

上海时间 00:16～00:18，直接操作 DeepSeek Harness 的 bidflow 页面。[操作时间](../../tests/fixtures/s1/fix3/desktop.log)以 UTC 记录，[11 张桌面截图](../../tests/fixtures/s1/fix3/screens.json)均可解码。本轮没有点击或批准权限弹窗。

| 检查点 | 预期 | 实际 | 证据 |
| --- | --- | --- | --- |
| 1a 重启并打开原项目 | 进入“冒烟·模拟”⑦ | 通过。正常退出后重新启动，主进程由 12076 变为 25121。项目处于⑦待确认，保留原④跨主体和暂停提醒 | [启动前](../../tests/fixtures/s1/fix3/process-before.log)、[启动后](../../tests/fixtures/s1/fix3/process-after.log)、d01～d05、[⑦现场](../../tests/fixtures/s1/fix3/d05-seven.jpg) |
| 1b 修改已有项目 | 取消⑥，保留④⑤⑦和既有补件 | **阻塞。** ⑦“更多”只有从某一步重跑、更换招标文件、停止、归档、登记投标结果。没有项目关口设置 | [更多菜单](../../tests/fixtures/s1/fix3/d06-more.jpg) |
| 1c 副本路径 | 若原项目不可改，用带原补件的副本验证 | **阻塞。** 列表行只可合册下载、归档，勾选后仅可批量归档。新建页可设关口，但只能从招标文件新建，无法继承已选补件。更换招标文件页提示后续实现。检查后取消空表单 | [列表](../../tests/fixtures/s1/fix3/d04-project-list.jpg)、[新建页](../../tests/fixtures/s1/fix3/d07-new-form.jpg)、[关口选项](../../tests/fixtures/s1/fix3/d08-new-gates.jpg)、[勾选后](../../tests/fixtures/s1/fix3/d09-selection.jpg)、[更换文件页](../../tests/fixtures/s1/fix3/d10-replace.jpg) |
| 2 替换 P1 与重选 | ⑦显示暂停，专用重跑停在⑥ | 未执行，保留现有身份证及引用 | [退出检查后的⑦](../../tests/fixtures/s1/fix3/d11-unchanged.jpg) |
| 3 重选、合册与解析 | P1 在 P4 前，统一水印时间 | 未执行，未生成新草稿。未取用旧草稿作为本轮证据 | 同上 |
| 4 岗位标签 | DSH 弹窗短名，悬停显示原文 | 未执行桌面验证。上表的悬停截图来自本地组件测试 | [本地组件截图](../../tests/fixtures/s1/fix3/hover.png) |
| 5 恢复关口 | 原项目为 `[4,5,6,7]` | 原设置始终未变，无须恢复。元信息、处理记录、原归组均与重启前一致 | [原设置](../../tests/fixtures/s1/fix3/meta-before.json)、[目录比对](../../tests/fixtures/s1/fix3/desktop-inventory.log) |

**为何没有用相同招标文件从头新建。** [归组完成时](../../bid/review.py#L95)会初始化空的补件处理记录，[保存人员补件](../../bid/review.py#L135)要求当前关口为⑥。新建时取消⑥会自动通过，没有已选 P1 可供换证后暂停。若在新建时勾选⑥，到⑦仍无法取消。按用户决定在此停止，未手改项目、未调用后台接口绕过界面。续验需要一个已选 P1、P4 且⑥不在人工关口列表的模拟项目，或能在界面调整现有项目关口。

入口已按用户决定放宽，桌面验证见 [S1-fix3b-NOTES](S1-fix3b-NOTES.md)。

## 四目录比对

比较相对路径、文件 SHA-256 及目录清单，目录数含根目录。[执行前](../../tests/fixtures/s1/fix3/before.log)、[测试后](../../tests/fixtures/s1/fix3/tests.log)、[桌面验证后](../../tests/fixtures/s1/fix3/desktop-inventory.log)三个时间点一致。

| 目录 | 文件数 | 目录数 | 新增 / 删除 / 变化 |
| --- | ---: | ---: | --- |
| projects | 4,876 | 457 | 0 / 0 / 0 |
| library | 375 | 40 | 0 / 0 / 0 |
| wiki | 42 | 10 | 0 / 0 / 0 |
| eval | 21 | 4 | 0 / 0 / 0 |

[产品代码与构建产物](../../tests/fixtures/s1/fix3/desktop-code.log)在桌面阶段未变。本轮没有新增或替换模拟条目，[S1-NOTES 模拟清单](S1-NOTES.md#模拟数据清单更新与清理)沿用 fix2。测试、日志和截图仅在本机保存。
