# P3-3b 任务：③ 确认投标人、④ 确认资料选用（一比一复刻 + 已确认的补充交互）

工作目录 `/Users/ooo/Documents/AIwork/bidflow`。规则同 `plugin/briefs/P3-1-shell.md`（一比一复刻、只做亮色、不自行发挥、不安装/不改 `~/.dsh`/不启动 DSH、不改 `projects/` 与 `library/` 真实数据，测试用副本）。前端源码在 `plugin/preview/src/`，改完在 `plugin/preview` 执行 `npm run build`。沙箱无网络，不装包。界面文字、注释、NOTES 用简体中文。

## 依据

1. 设计稿：`plugin/design/v2/Bidder.dc.html`、`plugin/design/v2/Pick.dc.html`（共用 `ProjectHeader.dc.html`），一比一复刻。
2. 用户已确认的补充交互：`plugin/design/v2-confirm/09-第3批待确认.html` 第 8–15 项，照图实现。
3. 原文位置一律用已有的“位置1、位置2”共用组件（`10-原文位置显示.html`），前端不出现 U 编号。预览用已有的页内预览面板。
4. 参考已完成的 ② 页实现（`plugin/briefs/P3-3a-NOTES.md`）的结构与写法。

## 真实数据

- ③：`bid/build.py` 的 `bidder_info()`＝企业资料库 `library/公司档案.md`（`bid/library.py` 的 `profile()`）打底，项目 `bidder.md` 覆盖；字段表 `BIDDER_FIELDS`。“本次投标”字段（授权代表、手机、邮箱、授权代表身份证号、投标日期、银行账号等，以 `公司档案.md` 写明“不入库”的为准）只存项目 `bidder.md`。“用在 N 处”“已填入全文”按招标模板/正文中的【占位】统计（据实计算，算不出的不显示，不编数字）。
- ④：`out/picks.json`（每节：use 采用的资料 id、assess 每份资料的 verdict/reason、gap 缺口、refs）、`out/sections.json`、`out/outline.json`；资料库模块与 M 编号见 `bid/library.py`。“缺资料 / 原件”等筛选与计数据实计算。
- 开发与测试：`projects/上海银行`（已过 ③④，有 picks.json、sections.json）为主；`projects/P2浦发` 当前停在 ②，用户确认 ② 后会跑出真实数据，届时由审核方补验。两份都用副本测试。

## 交互要点（照确认图）

- ③：投标主体下拉（资料库里的主体；现有 1 个）；“＋ 新增主体…”弹窗保存为资料库新主体档案并选中（写 `library/` 下新文件，测试用副本）；“在资料库中编辑 ›”在资料库页面完成前，先在页内预览面板打开该主体档案；“本次投标”输入框离开即保存到项目 `bidder.md`，显示“已保存”；“确认投标人”沿用关口放行。
- ④：表格按设计稿（节、采用的资料、状态）；“全部 / 缺资料 / 原件”筛选；“指定资料”弹窗（资料库模块按类别、可搜索、可预览、可多选）；“AI 撰写”（状态变“AI 按招标要求撰写 · 加批注”，可撤销）；右侧详情“从资料库添加 / 替换”、“预览 Mxx 原文”（页内预览面板）、对应台账 R 编号悬停显示摘要；“确认选用，开始写作”沿用关口放行。
- 人工修改（指定资料、AI 撰写、主体选择、本次投标字段）记入 `samples/human.jsonl`；后续写作步骤读取的 picks/bidder 数据要能识别这些人工结果（确认 `bid/` 写作步骤读法，必要时补字段并兼容旧数据）。

## 测试

- 引擎/Host：新增命令或接口的单元测试（上海银行、P2浦发 副本）。
- 前端渲染：用上海银行副本渲染 ③④，断言主体字段、筛选计数、节数与 picks.json 一致，无 `U\d{4}` 文本。
- `.venv/bin/python -m unittest discover -s tests`；`plugin/bidflow` 下 `node --test test/host.test.mjs`、`node --test test/client.test.mjs`。

## 交付

`plugin/briefs/P3-3b-NOTES.md`：逐区块与设计稿/确认图对照、数据来源、新增命令与字段、测试结果、待用户确认项。
