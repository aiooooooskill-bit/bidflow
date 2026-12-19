# P4-1 打包方案（2026-12-19 定稿）

## 目标

bidflow 作为一个可独立安装的 DSH 组合包，从私有 GitHub 仓库安装和更新；macOS、Windows 都能用；卸载、重装、更新插件或升级 DSH 都不丢项目数据。

## 依据（DSH 官方，deepseek-harness @9e7a095，运行版本 0.3.0-rc.4）

| 事项 | 官方规则 | 出处 |
|---|---|---|
| 组合包 | `package.json` 声明 `dsh.bundle.patch`；patch 按包名引用插件 | `docs/user/develop/basic/publish.zh.md` |
| 版本声明 | `engines.dsh` 写 `^<运行版本含预发布后缀>`，安装和启动都会检查 | 同上；dsh-doc `references/dsh-version.md` |
| 从 Git 安装 | 拉的是源码，不跑 build；要么写 `prepare`（用户需授权构建脚本），要么把构建产物提交进仓库 | 同上“构建脚本这道坎” |
| 可更新的条件 | 以“固定到 40 位提交”的 Git spec 安装才标为 `git` 可更新；分支、tag、范围安装的不可更新 | `packages/boot/plugin-manager/README.zh.md` |
| 新版本来源 | Git 组合包的新版本由**插件索引**列出；插件页显示“有新版本”，用户点更新 | `docs/user/guide/plugin-market.zh.md` |
| 更新过程 | 先删旧包，再装新包；新版装不上或起不来，自动重装旧版（`restore`） | plugin-manager README |
| 卸载 | 取消选择 → 卸载贡献 → `pnpm remove` 删除包目录 | 同上 |
| 插件描述 | `locale/*.json` 的 `meta.title`、`meta.description`；`meta.detail` 只放一张功能图的文档，中文用 `docs/DETAIL.zh.md` | dsh-doc `references/plugin-details.md` |
| DSH 卸载清理 | 官方清理脚本删除整个 `~/.dsh` | `docs/user/guide/desktop-uninstall-cleanup.zh.md` |

**结论**：插件安装目录和 `~/.dsh` 都不能放用户数据。

## DSH 版本适配（0.3.0-rc.4）

- 最新版：npm `latest`/`next` 与 GitHub `dsh-v0.3.0-rc.4`（2026-12-17）均为 **0.3.0-rc.4**；桌面端已是 rc.4。
- 插件当前声明 `^0.3.0-rc.2`。已逐条核对 `docs/upgrade-guide/v0.3.0-rc.2/`（11 条）、`v0.3.0-rc.3/`（5 条）和 rc.3、rc.4 发布说明：涉及 `session/page`→`session/events`、`session.fork`、`ctx.agents.register`、执行主机、workflow/Ralph 移除、CUA 默认开启、聊天预设工具收窄、模型目录与图片上限。bidflow 源码（`index.js`、`host/`、`preview/src`、`cordis.patch.yml`、构建出的 `client.js`）都不使用这些接口；bidflow 预设显式列出插件，不受 CUA 和聊天预设改动影响。按官方 `dsh-upgrade-plugin` 分类属于“声明过期”，只需改版本声明。
- 改动：`engines.dsh` 改为 `^0.3.0-rc.4`（以运行版本为下限，含预发布后缀）；插件索引里每个版本的 `engines.dsh` 与包内一致。
- 测试实例：`tests/dsh-web.command` 用 `npx --prefer-offline @deepseek-ai/dsh`，命中了本机缓存，**当前运行的是 rc.3**。改为固定 `@deepseek-ai/dsh@0.3.0-rc.4`，以后 DSH 升级时同步改这一处和 `engines.dsh`。
- **由 Codex 一并完成，作为 P4-1 第 0 步**，顺序：
  1. 确认没有测试正在使用该实例（端口 3080 上无进行中的解读/写作任务；有则停下问用户）。
  2. 只停掉 `tests/.dsh-web` 的 rc.3 实例（按进程号，命令行含 `dsh web --host 127.0.0.1`、工作目录为 `tests/.dsh-web/workspace`），不碰桌面端。
  3. 改 `tests/dsh-web.command` 为 `@deepseek-ai/dsh@0.3.0-rc.4`，从仓库根运行它，仍用默认端口。
  4. 改 `engines.dsh` 为 `^0.3.0-rc.4`，按下面“验证”确认后再做第 1 节起的打包改动。
  - 否则 rc.3 实例会因版本不符拒绝加载 bidflow。
- 验证：用 `cordis_inspect` 的 `Runtime.getVersion` 确认运行版本为 rc.4；`list_bundles` 中 bidflow 为启用、无 `incompatible-version`；打开 bidflow 页面能列出项目。

## 现状问题

1. 插件包只含 JS；Python 引擎 `bid/`、`bin/bid`、技能 `.dsh/skills/`、`wiki/`、`eval/` 都在仓库根，靠 `repoRoot` 默认值 `/Users/ooo/Documents/AIwork/bidflow` 找到。别人的机器上装上就不能用。
2. 项目、资料库、wiki、待合入、评测集默认都在 `repoRoot` 下。
3. 只能在 macOS 跑：`bin/bid` 是 sh 脚本；`.venv/bin/python` 写死；OCR 是 Swift 编译的 `bin/vision`（Apple Vision）。
4. `locale/zh.json` 的 `meta.detail` 指向英文文档。

## 方案

### 1. 包结构：`plugin/bidflow/` 是唯一的包根

```
plugin/bidflow/
├── package.json  cordis.patch.yml  index.js  client.js（构建产物，提交入库）
├── host/  locale/  docs/DETAIL.md  docs/DETAIL.zh.md  icon.svg
├── engine/            # 原仓库根的 bid/、pyproject.toml、uv.lock 移入
├── skills/            # 原 .dsh/skills/
├── defaults/wiki/     # 出厂 wiki（只读种子）
├── defaults/eval/     # 出厂评测集（只读种子）
└── bin/vision（macOS）
```

- 直接移动，不留旧路径、不留兼容层；`repoRoot` 配置项删除。
- `client.js` 由 `plugin/preview` 构建后提交，Git 安装不需要构建权限。
- 根目录的 `ocr_*.py`、`dbg_*`、`extract_pdfs.py`、`build_report.py`、`verify_docx.py` 等早期脚本：确认无引用后删除。

### 2. 数据目录

| 平台 | 默认 | 说明 |
|---|---|---|
| macOS | `~/bidflow`（`/Users/<用户>/bidflow`） | 不放 `~/Documents`：开了“桌面与文稿 iCloud 同步”时会把 1 GB 以上的项目目录和锁文件同步上云 |
| Windows | `%USERPROFILE%\bidflow`（`C:\Users\<用户>\bidflow`） | 不放“文档”：常被 OneDrive 重定向；不放 `%APPDATA%`：用户找不到 |

- 插件配置新增 `dataRoot`（可选绝对路径），留空用上表默认值，用 `os.homedir()` 计算。
- 目录结构：`projects/ library/ wiki/ wiki/_pending/ eval/ runtime/ .bidflow/`。Host 把这些路径经现有环境变量 `BIDFLOW_PROJECTS/LIBRARY/WIKI/PENDING/EVAL` 传给引擎。
- **首次启动播种**：`wiki/`、`eval/` 不存在时从 `defaults/` 复制；已存在的一律不覆盖。之后出厂 wiki 有更新，进知识页“待合入”由用户决定，不自动覆盖用户已演进的 wiki（与知识页“应用内 RSI 闭环”一致）。
- 数据目录写一个 `bidflow-data.json`（`{ "format": 1 }`），只用于识别目录；暂不做格式迁移。
- **对话工作区**：每个项目的会话以数据目录为工作区自动创建（现有 `client-main.js` 的 `sessions.create` 逻辑，cwd 改为数据目录）。资料库会话同理。

### 3. Python 引擎运行

- 依赖 `uv`（macOS、Windows 都有官方安装包）。Host 启动时检查 `uv` 是否可用，不可用时页面给出安装说明，不自行下载。
- 运行：`uv run --project <包>/engine --frozen -q python -m bid ...`，虚拟环境放 `<数据目录>/runtime/venv-<插件版本>`（`UV_PROJECT_ENVIRONMENT`）。插件更新后自动建新环境，旧环境由 Host 启动时清理。
- Host 直接 `execFile` uv，不再经过 `bin/bid` sh 脚本，Windows 不依赖 shell。
- 评测（`knowledge.js`）同样走 uv，不再写死 `.venv/bin/python`。

### 4. 跨平台

| 项 | macOS | Windows |
|---|---|---|
| 引擎启动 | uv | uv |
| 扫描件 OCR | 现有 `bin/vision`（Apple Vision） | 暂不做（扫描件识别不可用） |
| 项目名校验 | 现规则 | 另禁 `<>:"\|?*`、结尾空格和点、`CON`/`NUL` 等保留名 |
| 路径长度 | — | 数据目录短路径 + 检查完整路径不超过 260，超长时提示改短项目名 |
| 替换文件 | `rename` | Word 打开文件时 `rename` 会报 `EBUSY/EPERM`，提示“请先在 Word 中关闭该文件” |

- Windows 只做代码兼容，不在测试范围内（AGENTS.md 第 10 条）。

### 5. 插件描述与版本

- `package.json`：`name` 改为 `bidflow-dsh`（去掉 `@local` 作用域）；**删除 `"private": true`**——官方索引生成器会跳过标了 private 的组合包（仓库本身私有，不发 npm，不影响保密）；`version` 从 `0.1.0` 起按 SemVer；`engines.dsh` 为 `^0.3.0-rc.4`（见上文“DSH 版本适配”）。
- `locale/zh.json`、`en.json`：`meta.description` 写清用途、入口位置（左侧栏“bidflow”）、只用本地模型、数据目录位置、卸载不删数据；`meta.detail` 中文指向 `docs/DETAIL.zh.md`。
- `CHANGELOG.md` 每个版本一段。

### 6. 发布与更新

- 公开仓库 `aiooooooskill-bit/bidflow`（2026-12-19 由私有改为公开，便于免登录托管索引和安装）。
- 发版：改 `version` → 提交 → 打 tag `vX.Y.Z[-rc.N]` → `node market/build-index.mjs` 生成 `market/index.json`（Git 源，`path: plugin/bidflow`，固定到 tag 指向的提交；官方生成器不在 npm 包里，此脚本按同一格式生成，并用官方 `parseMarketIndex` 校验）→ 提交索引并推送 tag。
- 用户侧：插件页“实验性插件”打开“自定义插件索引”，添加索引源 `https://raw.githubusercontent.com/aiooooooskill-bit/bidflow/main/market/index.json`（官方要求免登录、无重定向的 `http(s)` URL）；在“发现”里安装。之后有新版本时卡片显示“有新版本”，点更新；失败由 DSH 自动回滚旧版。
- 首装也可手动：`dsh plugin --profile desktop add "git+https://github.com/aiooooooskill-bit/bidflow.git#<提交>&path:/plugin/bidflow"`。

## 验收

1. 在一个全新 profile 里按“用户侧”步骤从索引安装 → 新建项目 → 数据出现在 `~/bidflow/projects/`。
2. 发一个 `0.1.1` → 插件页显示“有新版本” → 更新 → 原项目仍在、可继续。
3. 卸载插件 → 重装 → 原项目、资料库、wiki 修改全在。
4. 故意发一个装不上的版本 → 更新失败后自动回到旧版。
5. 数据目录配置为其他路径后生效。
