# P3-9 总控会话进度通知交付记录

2026-12-13 · [实施简报](P3-9-session-notices.md) · [确认稿](../design/v2-confirm/16-总控会话待确认.html)

采用确认稿的 A / A / A。模型子任务仍由宿主调度器按原并发配置执行。关键节点的提醒以用户侧消息进入对应项目的总控会话，助手查进度后用中文简报。没有新增界面元素或写操作工具。

## rc.1 宿主调用核实

宿主可以直接调用 `sessionController.prompt(request, signal)`。使用可选注入，无需前端代发，也无需构造调用身份。以下行号相对于本机核对的源码目录 `/private/tmp/claude-501/s/221998397111/scratchpad/dsh-rc1/packages/`。

| 核实项 | 源码位置 | 结论 |
| --- | --- | --- |
| 服务及请求 | `api/session-controller/src/index.ts:62–66,117–119,281–305` 和 `types.ts:268–282` | Cordis 服务名为 `sessionController`，远程命名空间为 `session`。每次用 `randomUUID()` 生成新的 `requestId`，传入已绑定的 `sessionId`、`mode: 'queue'` 和一段非空文本。 |
| 调用身份 | `typert/protocol/src/index.ts:266–275`、`typert/protocol/src/principal.ts:8–17` 和 `api/session-controller/src/index.ts:297–305` | 宿主进程内直接调用时，`ctx.invocation` 可为 `undefined`。`principalOf` 允许缺省，非空内容记录为用户消息。 |
| 恢复会话 | `api/session-controller/src/commands.ts:346–348,570–574` 和 `agent.ts:165–190,286–319` | 先复用活跃会话，否则按已有记录恢复并合并并发恢复请求。记录不存在时返回 `session/not-found`，不会调用新建会话的路径。 |
| 排队与取消 | `api/session-controller/src/commands.ts:387–411` 和 `index.ts:275–285` | 排队调用 `agent.followup`，回执只代表已入队。插件卸载或服务解绑会取消尚未发出的通知。rc.1 在进入接收流程前检查取消信号，已交给 DSH 的消息无法由该信号撤回。 |

## 文件和行为

- [宿主入口](../bidflow/index.js)、[调度器](../bidflow/host/scheduler.js)、[通知模块](../bidflow/host/notices.js)、[文件读取](../bidflow/host/files.js)接通了状态回调。调度器只传出运行状态、关口编号和错误上下文。通知模块只读 `files.session(project)` 的绑定，不改写已绑定的空会话。没有服务、没有绑定、会话已删除或项目是多包父项目时跳过。其他发送失败每条只记一次警告。同项目按入队顺序发送，不阻塞调度或其他项目。
- [客户端源码](../preview/src/client-main.js)和[构建产物](../bidflow/client.js)在开始或继续前等待 `getSession`。确认投包后，各子项目独立绑定和启动。若勾选打开会话，复用首个子项目刚取得的会话。绑定失败仍启动项目。暂停和停止不建会话。
- [助手预设](../bidflow/cordis.patch.yml)把通知限定为只读汇报。用户可直接查询。涉及操作时，先复述项目、动作和影响，等用户在下一条消息明确确认。重跑要说明归档范围。人工关口仍在项目页确认，助手不直接改文件、不填价格或税率。
- [对话工具](../bidflow/host/tools.js)扩充了只读返回。`bidflow_status` 提供最近一段运行的耗时、文件及已完成的审查统计。耗时按本次启动到停止计，不累计关口间的人工等待。审查问题数采用当前“不满足”条数，未做审查时不报零。`bidflow_gate` 提供对应页面、关口要点和解读页“09-待澄清清单”的条数，包含仅在原文标注的待澄清项。
- [宿主测试](../bidflow/test/host.test.mjs)和[客户端测试](../bidflow/test/client.test.mjs)增加了通知、会话绑定顺序和只读摘要的验证。

## 通知正文样例

| 节点 | 发入会话的完整文本 |
| --- | --- |
| 开始解读，分包示例 | 【bidflow 通知】开始解读：银行撮合 · 包2（共 2 包，本包：终端账号，预算 138 万元）。运行到 ① 解读确认。 |
| 继续全流程 | 【bidflow 通知】继续全流程：上海银行。运行全流程。 |
| 到人工关口 | 【bidflow 通知】① 解读完成，等你确认。 |
| 出错停下 | 【bidflow 通知】失败项目的“章节角色”出错，运行已停止。报错原文：模型流结束异常（测试模型故障）。 |
| 仅解读的运行正常结束 | 【bidflow 通知】解读已全部完成。 |
| 全流程自然完成 | 【bidflow 通知】全流程完成。 |

开始文案按运行范围区分。`views` 对应“开始解读”，`all` 或默认范围对应“继续全流程”。包数按父项目 `lots.json` 的全部包计算，包名和预算按子项目 `meta.json` 的包号匹配。关口编号取进入关口时的 `engine.status().gate`，引擎的 `gates` 只含状态，中文名称按项目页 ① 至 ⑦ 对应。报错保留原因，去掉命令包装和内部任务键，已知状态译为中文，单元号显示为“位置N”。

局部重做、目录调整、逐段检查和单章重写仅在出错时通知。单个子任务结束、重复点击已运行的项目、手动暂停或停止均不另发。按简报，人工确认终稿触发的 `complete()` 不发送完成通知。

## 技能引用核查

旧的 [bid-run](../../.dsh/skills-retired/bid-run/SKILL.md) 已移出 `.dsh/skills/`，保留[停用说明](../../.dsh/skills-retired/README.md)。检索未发现运行代码或测试按名称依赖它。[P1 引擎简报](P1-engine.md)已标明停用，P3-9 简报和确认稿保留原始决策。命令行 `bin/bid next` 保持原样。

其余 13 个子技能均通过 [wiki.rules](../../bid/wiki.py) 和 [skill_rules](../../bid/project.py) 参与引擎出题，全部保留。

| 引用文件 | 仍在使用的技能 |
| --- | --- |
| `bid/roles.py`、`bid/steps.py` | `bid-map`、`bid-label`、`bid-facts`、`bid-ledger`、`bid-discover` |
| `bid/build.py`、`bid/sections.py`、`bid/pick.py` | `bid-outline`、`bid-assign`、`bid-sections`、`bid-pick`、`bid-review` |
| `bid/fix.py`、`bid/build.py`、`bid/written_pages.py` | `bid-holes`、`bid-template`、`bid-write` |

## 验证与遗留

| 执行目录 | 命令 | 结果 |
| --- | --- | --- |
| 仓库根目录 | `.venv/bin/python -m unittest discover -s tests` | 92 项通过 |
| `plugin/bidflow` | `node --test test/host.test.mjs` | 29 项通过，0 项跳过 |
| `plugin/bidflow` | `node --test test/client.test.mjs` | 16 项通过，0 项跳过 |
| `plugin/preview` | `npm run build` | 通过，已生成 `plugin/bidflow/client.js` |

另用现有 YAML 解析器校验了预设。测试使用临时目录、项目副本、模拟会话控制器和模拟模型。覆盖同项目顺序、跨项目独立、发送失败后继续、卸载取消、无绑定和失效绑定、多包、局部运行、错误位置转换、七个关口的摘要及前端绑定时序。测试前后对比 `projects/` 下 3,841 个文件的相对路径与 SHA-256，结果一致。未安装或重启 DSH，未改动 `~/.dsh`，未提交 Git。

**待 Claude 实机验收**　确认旧空会话首轮后侧栏显示原有标题，新建多包项目各自收到通知。用本地 Qwen 验证简报质量、通知只查不操作、用户明确确认后的工具调用。二次确认由助手预设约束，本次没有在写工具中增设确认机制。若引擎状态也无法读取且无法确定步骤，通知使用“流程调度”兜底并保留错误原因。

## Claude 复核与实机验收（2026-12-13）

- 复跑测试：Python 全部通过，宿主 29 项、客户端 16 项通过，客户端构建 13,808,237 字节。已重装插件、重启 DSH。
- 用 `XX银行撮合` 三个项目的副本（停在 ①）在桌面端点“继续”：
  - 会话先绑定，侧栏标题由“新会话”变为“bidflow · 验收撮合 · 包1”。
  - 会话收到两条通知：“继续全流程…（共 2 包，本包：…）”和“① 解读完成，等你确认”。助手每条都先查进度再回复，用时 6～11 秒，数字与项目一致（1172 段、742 条台账、67 处信息缺口、待澄清 0 条，与 09-待澄清清单一致）。
  - 在会话里发“从台账那步重跑”：助手复述影响（归档台账及下游产出，仍会停在 ①），请用户确认，没有调用工具。事后检查项目仍等待关口 ①，无重跑事件。
- 观察到的小问题（不阻塞）：
  - 真实项目 `XX银行撮合` 的 `lots.json` 是 fix1 之前生成的，包名仍带“，限价138万元（含税）。”，所以通知里包名和预算重复。新上传的项目没有这个问题。重新生成要改真实项目数据，待用户决定。
  - 项目已在关口时点“继续”，开始通知和关口通知几乎同时到达，两次回复内容相近。
- 验收副本已删除。会话“bidflow · 验收撮合 · 包1”留在 DSH 里供查看，未删除。
