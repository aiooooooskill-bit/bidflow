# P3-3a 任务：② 确认目录（一比一复刻 + 已确认的补充交互）

工作目录 `/Users/ooo/Documents/AIwork/bidflow`。规则同 `plugin/briefs/P3-1-shell.md`（一比一复刻、只做亮色、不自行发挥、不安装/不改 `~/.dsh`/不启动 DSH、不改 `projects/` 真实数据，测试用副本）。前端源码在 `plugin/preview/src/`，改完在 `plugin/preview` 执行 `npm run build`。沙箱无网络，不装包。界面文字、注释、NOTES 用简体中文。

## 依据

1. 设计稿：`plugin/design/v2/Outline.dc.html`（共用 `ProjectHeader.dc.html`），一比一复刻。
2. 用户已确认的补充交互：`plugin/design/v2-confirm/09-第3批待确认.html` 第 1–7、13–15 项（② 部分与三页共用部分），照图实现。
3. 原文位置显示规则：`plugin/design/v2-confirm/10-原文位置显示.html`（已由 P3-1d 做成共用组件，直接复用；前端不出现 U 编号）。
4. 真实数据：`projects/P2浦发`（已停在 ② 关口）：`out/outline.json`（volumes→chapters：id/title/form/refs/template/template_end/entries；other=全文格式要求；skipped=不需写进文件）、`out/ledger.json`（no/types/refs/summary）。P2浦发：1 卷 14 章；246 条台账：152 已归章、9 全文格式要求、15 不需写进文件、70 没有去向。另用 `projects/上海银行`（已过 ②）做第二份真实数据。

## 页面

- 顶部关口条：标题“响应文件 N 卷 M 章，按招标文件……格式编排”（据实）；说明行的四个数字实时计算（已归章 / 全文格式要求 / 不需写进文件 / 没有去向）。
- 每卷一张表：拖动手柄、编号、章节、写法、条目数、招标格式（位置组件）、操作（改名、查看条目、移动条目到…、删除章节…）；卷标题行“＋ 新增章节”。
- 右侧（或设计稿位置）三块：没有去向（逐条分配… / 全部交给逐条审查）、全文格式要求（查看全部，可指定到某一章）、不需写进文件（查看并调回某条）。
- “确认目录”沿用关口放行；没有去向不为 0 时也可确认，确认时这些条目记为“交给逐条审查”，按钮旁提示数量。

## 引擎（bid/）新增 JSON 命令，全部带单元测试并用 P2浦发 副本断言

- 改名、新增章节（写法：正文/模板/报价/原件）、删除章节（条目进“没有去向”）、调整顺序（同卷内，保存后编号按新顺序重排，台账内的章节引用同步）、移动条目（目的地：某章 / 全文格式要求 / 交给逐条审查 / 不需写进文件 / 没有去向）、全部交给逐条审查。
- outline.json 增加“交给逐条审查”去向（新字段，如 `review`），旧数据兼容。
- 让 AI 按意见调整：重跑 outline 步骤（走现有调度器、本地模型），用户意见附加进题目；调整前的 outline.json 备份，可“撤销这次调整”；意见在 `wiki/_pending/` 生成待审条目（同 P3-2 规则）。顶部显示“已按意见调整：改了哪几章 · 撤销”。
- 所有人工操作记入 `projects/<项目>/samples/human.jsonl`。
- 关口放行前保存最终 outline；后续步骤（prep/sections/pick…）读取的仍是 outline.json，确认这些步骤能读新增字段。

## 测试

- 引擎命令单元测试（P2浦发、上海银行副本）；Host RPC 测试；前端渲染测试：用 P2浦发 副本渲染 ② 页，断言 14 章、四个数字（152/9/15/70）、无 `U\d{4}` 文本。
- 测试里不调真实模型（AI 调整用假模型）；真实模型验收由审核方做。
- `.venv/bin/python -m unittest discover -s tests`；`plugin/bidflow` 下 `node --test test/host.test.mjs`、`node --test test/client.test.mjs`。

## 交付

`plugin/briefs/P3-3a-NOTES.md`：逐区块与设计稿/确认图对照、新增命令与数据字段、测试结果、待用户确认项。
