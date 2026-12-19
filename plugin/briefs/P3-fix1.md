# P3 修复（第 1 轮，来自桌面验收）

范围同 `plugin/briefs/P3-page.md`（只改 `plugin/bidflow/`，必要时补测试；不安装、不改 `~/.dsh`、不启动 DSH）。

## 问题与要求

1. **复用会话发不了消息**（必修）：现在 Word 预览 / 打开助手会话复用的会话是用 `ctx.sessions.create({ cwd, agentPreset })` 建的空白会话，没有绑定工作区；在会话里输入消息会弹出“选择工作区”，发不出去；侧边栏标题是“新会话”。
   - 改为：用 Client 服务 `ctx.workspaces`（官方 `dsh-rc5/packages/api/workspace-controller/src/client/service.ts`：`list` 快照、`create({ path })`）找路径等于 `repoRoot` 的工作区，没有就 `create({ path: repoRoot })`；然后 `ctx.sessions.create({ workspaceId, agentPreset: 'bidflow', sessionId: 已存的id })`。
   - 建好后用 `session.rename('bidflow · <项目>')` 设标题（`dsh-rc5/packages/api/session-controller/src/client/contract/session.ts` 第 126–131 行；通过 `ctx.sessions.using(id, …)` 拿到 session）。
   - 已存的会话 id 失效（被删除/归档）时重建；`inject` 和 `package.json` 的 `dsh.client.inject` 补上用到的包（`@deepseek-ai/dsh-api-workspace-controller`）。
2. **产出预览看不到**：点“产出”里的文件后，预览出现在页面最底部、不在视口内。打开后自动 `scrollIntoView`（平滑），并给预览卡片一个“返回顶部/关闭”的操作（已有关闭按钮，保留）。
3. **表格首列太窄**：产出表格的“字段”列被挤成两行（如“项目名称”），首列加 `white-space: nowrap` 或合适的最小宽度。
4. **新建项目后的选中闪动**：上传成功后先显示别的项目再跳到新项目；改为直接选中新项目（先插入列表再选中，不等下一次 5 秒轮询）。
5. **加载中按钮不可点**：切换项目后详情区在“正在读取…”时按钮仍占位但点击无效；加载期间按钮显示为禁用态，读取完成后再启用。

## 测试与交付

补对应测试（工作区查找/创建、会话重建、重命名调用、选中逻辑等可用假 ctx 测）；`node --test test/host.test.mjs`、`node --test test/client.test.mjs`、Python 测试全过。在 `plugin/briefs/P3-page-NOTES.md` 末尾追加“修复第 1 轮”一节。
