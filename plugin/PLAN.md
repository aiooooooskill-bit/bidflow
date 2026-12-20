# bidflow DSH 插件开发计划（2026-12-10 第三版·定稿）

## 已定事项

- 宿主：DSH 桌面版 0.2.2-rc.5（npm latest），`engines.dsh: ^0.2.2-rc.5`；按官方规范打包（`docs/user/develop/`、dsh-doc 技能），不参考 bidv4。
- 模型：**只用本地模型**（DSH 通道 `qwen`，Splash/Qwen）。推理强度默认跟随 DSH 当前设置，插件配置可覆盖。
- 页面：**一比一复刻新设计稿** https://claude.ai/artifact/CMLoahZXNn1qi24EnqcrHx（28 页，副本在 `design/v2/`；旧的 `design/mockups.html` 作废）。只做亮色，颜色完全用设计稿色值（不做暗色）。与稿不同之处先出确认图给用户确认（`design/v2-confirm/`）。
- 流程按设计稿：7 个人工关口（新建时可选停哪些，⑤⑦ 必停）；⑥ 审查为可选支线；写完正文随时可导出草稿；投标结果在项目头部登记（⑦ 之后）；Vanish 移交后置。
- LoRA：本期只导出数据集，训练后置。
- 解读/目录质量通过 wiki + 评测集优化（`eval/`，改 wiki 前后各跑至少 2 次）。
- 报价/税率不填（no-quote-filling 规则）。
- 分工：Codex（gpt-6.2-sol，xhigh）写代码，Claude 审核并实测。

## 架构

```
页面（设计 A）──fetch /api/bidflow/*──▶ Host 插件
                                         ├─ 调度器：领题 → ctx.llm 直接调模型（并发池）→ 交卷 → 补派
                                         ├─ 工具（总控对话用，可选）
                                         └─ 子进程 bin/bid（Python 引擎：出题、核对、合并、状态）
总控会话（可选）：只用于对话、答疑、人工关口，不参与派题
```

- **程序调度、直接调模型**：不再由 LLM 总控中转，也不为每题开子会话。
- **全文共享前缀**：每个模型请求 = 第 1 条消息“招标文件全文”（各步骤一致，先预热）+ 第 2 条消息“本步骤规则 + 本题”。任务里不再重复附带本章原文。
- **步骤依赖与流水线**：章节角色 → 逐段标注（按章）；每章标注完成即开始该章台账。全书标注完成后提取项目概况，概况与台账都完成后生成九份解读。
- **引擎与模型解耦**：Python 引擎不调模型，只出题、核对；Host 调度器调模型。另提供 `bid run` 本地调度器（直连 OpenAI 兼容接口），用于测试和评测。

## 验证结论（详见 `docs/OSS-RESEARCH.md`、`docs/REFRESH-OPTIONS.md`）

| 项 | 结论 |
|---|---|
| 插件加载、左侧入口 + 主区页面 | 通过；`dsh plugin --profile desktop add` 后热加载 |
| 页面 → Host | 用 `ctx.connection.fetch.register` 注册 `/api/bidflow/...`，页面 `fetch('api/bidflow/...')`；不要用 `connection.rpc.handle` |
| Host 端依赖 | 不 import 任何 `@deepseek-ai/*` 包；工具用原始 ToolDefinition |
| Host 直接调模型 | `inject: ['llm','agentDefaultModel']`；`ctx.llm.prepareCall({provider,model,maxTokens,reasoningEffort})` → `call.stream({...call.config, messages})`；stream 参数不能多加调用配置 |
| Word 预览 / 打开会话 | `sidebarRight.openResource`（需一个会话）/ `sessions.create({agentPreset})` + `uiWorkspace.openSession` |
| 人工关口 | 工具内 `ctx.userQuestions.ask`；确认、授权类操作仅用户 |
| 进度刷新 | 先用页面轮询 + 版本号，页面不可见时暂停 |
| 解读耗时（本地 Qwen，默认推理强度，顺序执行） | 浦发 553 单元 4.7 分钟；上海银行 954 单元 12.8 分钟；全部步骤命中共享前缀缓存 |
| 解读质量（对比 Claude 版） | 有无要求一致 93%；分歧在废标/资格/格式边界，已用评测集调了 4 条口径并合入 wiki |

## 开发分期

| 期 | 内容 | 验收 |
|---|---|---|
| **P1 引擎接口与流水线** | `bid` 新增 JSON 接口：`prefix` / `lease` / `submit` / `status`；状态改为多步骤并行（含旧状态迁移）；任务改为共享前缀格式；`bid run` 本地调度器；保留 `bid next` 兼容 | 单元测试（假模型）全过；本地 Qwen 跑验证浦发解读全段，耗时低于顺序执行，缺漏可自动补问 |
| P2 Host 调度器与插件骨架 | 按官方规范的正式插件包；Host 调度器（ctx.llm、并发池、重试、取消、预热）；`/api/bidflow/*`；对话工具；插件配置（模型、推理强度、并发、超时） | 在桌面客户端里从页面启动解读并跑完 |
| P3-1 骨架与入口 | 全局顶栏、项目头部与流程条、总览（待你处理、统计、列表分页）、新建项目（关口勾选）、项目进度；引擎：关口、暂停、从某步重跑、归档、结果登记、审查可选 | 逐页对照设计稿 + 桌面实测 |
| P3-2 ① 解读 | 招标原文、① 确认解读（核对、退回重做、修正标注） | 同上 |
| P3-3 ②③④ 组织 | 确认目录（拖动、改名、移动条目）、确认投标人、确认资料选用 | 同上 |
| P3-4 ⑤ 写作 | 成品与原文对照、补填、逐章批注 | 上海银行续跑 |
| P3-5 ⑥⑦ 审查与终稿 | 处理审查结论、确认终稿、合册下载、分册与份数 | 上海银行到终稿 |
| P3-6 资料库 | 方案模块、公司档案、资质证件与财务报表、人员、业绩 | 同上 |
| P3-7 成长与知识库 | 一同成长、方法论知识库、已归档 | 同上 |
| P3-8 特殊情况 | 补充文件、多包 | 同上 |
| P4-1 打包 | 包结构自包含（引擎、技能、出厂 wiki/评测集进包）、数据目录 `~/bidflow`（可配）、uv 运行引擎、macOS/Windows、插件描述与版本、公开 GitHub Release 压缩包链接安装（不用插件索引） | `briefs/P4-1-packaging.md` 验收 1–5 |
| P4-2 全流程验证 | 用安装出的插件跑嘉兴新建→⑦合册；多包/补充文件/暂停重跑；更新、卸载重装、重启后数据保留 | `briefs/P4-2-e2e.md`，通过后发 v0.1.0 |

## 当前进度（2026-12-15）

| 状态 | 批次 | 记录 |
|---|---|---|
| 完成 | P1、P2；P3-1（含 1b 会话、1c 预览、1d 原文位置）至 P3-8；P3-9 总控会话通知；T1 测试夹具 | `briefs/*-NOTES.md` |
| 完成 | 资料库重做 L1 解绑、L2 全文与字段（含 fix1–fix4b：精简与 wiki、主体绑定、按 wiki 识别、授权代表名单及 ⑦ 前可选） | 同上；方案见 `docs/LIBRARY-REDESIGN.md` |
| 未开始 | L3 检索（需确认图）、L4 评测 | `docs/LIBRARY-REDESIGN.md` |
| 完成 | P4-1 打包、P4-2 全流程验证（含 fix1 原件缺口占位）；2026-12-20 发布 v0.1.0 | `briefs/P4-1-NOTES.md`、`briefs/P4-2-NOTES.md`；遗留见 `docs/BACKLOG.md` B2–B6 |

各批只做了程序测试，DSH 桌面实测和真模型验收大多未做（已实机验收的只有 P2、P3-9）。P4 前集中补一轮：上海银行从 ⑤ 跑到 ⑦，补验 P2浦发 ④。旧 P3（按旧设计稿做的页面）已作废。
