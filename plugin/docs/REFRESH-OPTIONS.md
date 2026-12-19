# 页面进度刷新：三套方案（2026-12-10）

背景：进度真相在 `projects/<名>/state.json` 和 `events.jsonl`，由 Python 引擎写；写入来源有三个——总控会话里的 `bidflow_next`、页面按钮、命令行 `bin/bid`。页面（设计 A 流水线视图）需要看到步骤、子任务状态、需要人工处理的提示。

依据：DSH 0.2.2-rc.5 官方源码（`packages/client/connection`、`packages/session/session-projection`、`packages/api/remotes`），以及本次在你桌面客户端上的实测。

| | 方案一：页面轮询 | 方案二：服务端推流（SSE 式） | 方案三：会话投影 |
|---|---|---|---|
| 业界对照 | GitHub Actions 早期运行页、Jenkins Blue Ocean | Argo Workflows / Prefect UI 的事件流 | Temporal / 事件溯源的读模型 |
| DSH 官方机制 | `connection.fetch.register` 精确路由；页面定时 `fetch('api/bidflow/rpc')` | 同一类精确路由返回流式 `Response`（官方注明 SSE 响应原样透传）；Host 用 `fs.watch` 监听 `projects/*/events.jsonl` 推增量 | `ctx.sessionProjections.register` 折叠总控会话的 `tool/result` 等事件，`wire.view` 给页面现成视图 |
| 实时性 | 取决于间隔（建议 2 秒，可见时才轮询） | 亚秒级 | 只在总控会话有事件时更新 |
| 覆盖写入来源 | 全部（直接读文件） | 全部（监听文件） | 只覆盖总控会话；命令行和页面按钮的推进看不到 |
| 实现复杂度 | 低：已在验证插件里跑通 | 中：断线重连、首帧基线、订阅释放都要自己做；官方说明普通通知断线不重放，需要“基线 + 增量” | 中高：投影必须是纯函数、要管 `stateVersion`；页面是全局页，会话投影是按会话的，需要再聚合 |
| 资源开销 | 每 2 秒读一次小 JSON，可忽略；可加版本号，没变化时只回 `unchanged` | 常驻连接 + 文件监听 | 无额外请求 |
| 风险 | 几乎没有 | 桌面自定义协议对长连接流式响应的透传尚未实测 | 与“文件是唯一真相”冲突，容易两份数据不一致 |

## 建议

先用 **方案一**，加两个优化：

1. `listProjects` 返回每个项目的版本号（`events.jsonl` 的大小 + 修改时间），页面带上次版本号来问，没变就只回 `unchanged`；
2. 页面不可见（切到别的面板）时停轮询，回来时立即读一次。

方案二作为后续升级：等多个项目并行跑、需要秒级刷新时再做，届时先实测桌面端流式响应。方案三不建议作为主通道，只适合在总控会话旁边放“本会话进度”小组件。
