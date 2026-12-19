# F13-fix1：适用场景空值别撑高表格；资料库用例恢复原来的后端准备步骤

工作目录 `/Users/ooo/Documents/AIwork/bidflow`。审核 F13 时发现两处问题，其余部分通过。

## 1. 方案列表适用场景空值占两行

证据：`tests/fixtures/f13/web/01-modules.png` 中间那栏（改后）。

“还没人填（填了资料选用会更准）”在 24% 宽的列里折成两行，所有空值行都变成两倍行高，整张表比改前高出近一倍。原型中这句只占一行。

改法：只调样式，字段和列都不变。

- 列宽改为 模块 40 / 字数 12 / 图片 10 / 适用场景 38。如果仍然折行，单元格加 `white-space: nowrap`，超出部分用省略号截断，完整文字放进 `title`。
- “编辑”跟在提示后面，保持在同一行。
- 模块编辑页的同一提示不受影响，不用改。

## 2. 资料库用例的准备步骤被换成了静态快照

`client.test.mjs` 的“资料库只显示库内素材与关联……”原来用内嵌的 Python CLI 准备数据，写入人员和业绩后再渲染。F13 把这一步换成了 `tests/fixtures/f13/client-fixture.json`。这样带来两个问题：

- 后端快照的结构以后再变，这个用例也发现不了；
- 一个长期保留的用例依赖本次的取证目录。

原任务书写的“Python 不运行”，指的是不跑 Python 测试套件，不是禁止用例自带的 CLI 准备步骤。

改法：

- 恢复原来的 Python CLI 准备步骤和写入人员、业绩的流程，F13 新增的断言全部保留，包括按钮位置、空值提示、四种状态色、到期色和档案逐项勾选；
- 计数断言按原来的数据改回去；
- 用例不再读 `tests/fixtures/f13/`。

## 验证（只测改动点）

- 重建 `plugin/bidflow/client.js`，然后运行：
  `node --test --test-name-pattern='^资料库只显示库内素材与关联，不显示项目选用、审查缺件或团队岗位$' plugin/bidflow/test/client.test.mjs`；
- 在专用 DSH Web 实例（默认端口，确认是 `./tests/dsh-web.command` 启动的进程后再重启）重拍方案列表，存为 `tests/fixtures/f13/web/fix1-modules.png`，配和改前的对比图。

## 硬性约束

同 F13：

- 不改 `eval/`、真实 `library/`、真实 `wiki/`；
- 测试只放本地，直接改原文件，不提交 Git；
- 不调用模型；
- 不点击、不批准权限弹窗；
- 不读 `/Users/ooo/Documents/售前/合同/`。

## NOTES

追加到 `plugin/briefs/F13-library-page-NOTES.md` 末尾的“fix1”一节，写明列宽、截断方式、测试输出和截图。做完停下，等待审核。
