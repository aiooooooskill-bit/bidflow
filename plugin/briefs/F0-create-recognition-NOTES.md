# F0 建项识别验收记录

2026-12-18。在专用 DSH Web 中，五组原件副本各取得一份本地 qwen 答卷，均首答通过。两组分两包，三组按整项目投标，包号集合全部与程序扫描一致。四组递交截止时间与既有 facts 一致，P2 浦发的邀请函和正文相差两年，取到了正文时间。

## 五组原件实测

[本地模型配置](../../tests/fixtures/f0/route.json)为 qwen 的 `ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF:IQ3_XXS`，推理强度跟随当前通道。仅连接[本机 127.0.0.1:8000](../../tests/fixtures/f0/connection.log)。表中“原文 / 题面”分别统计入选原文字符和加上编号、换行及作答说明后的完整字符。耗时从调用 `streamOnce` 到流结束，包含等待通道的时间，不含上传、格式转换、扫描和核对。重问列为追加次数。点击项目名查看答卷、核对和原文引用。

| 项目 | 入题 / 扫描单元 | 原文 / 题面字数 | 耗时 | 重问 | 模型分包及依据 | scan | 递交截止与依据 | 既有 facts 对照 |
|---|---:|---:|---:|---:|---|---|---|---|
| [邮储法律法规](../../tests/fixtures/f0/邮储法律法规.json) | 257 / 1833 | 17685 / 19998 | 7.659 s | 0 | multiple，1 司法案例数据库 U0002，2 法律法规明文数据库 U0916 | 1、2，包名一致 | 2026-01-27 09:30，U0046 | 两子项目均一致 |
| [XX银行撮合](../../tests/fixtures/f0/XX银行撮合.json) | 288 / 1233 | 17466 / 19996 | 9.282 s | 0 | multiple，1 股权撮合数据及终端账号 U0026，2 债权撮合+产业链撮合+资本市场数据 U0027 | 1、2，包名一致 | 2026-08-06 09:30，U0061 | 两子项目均一致，递交开始为 09:00 |
| [上海银行](../../tests/fixtures/f0/上海银行.json) | 280 / 1073 | 17523 / 19997 | 5.670 s | 0 | none | 无编号包 | 2026-09-22 14:00，U0057 | 一致，递交开始为 13:30 |
| [嘉兴](../../tests/fixtures/f0/嘉兴.json) | 302 / 1021 | 13962 / 16590 | 4.911 s | 0 | none | 无编号包 | 2026-09-19 17:00，U0027 | 一致，开标为次日 14:30 |
| [P2浦发](../../tests/fixtures/f0/P2浦发.json) | 206 / 554 | 14655 / 16611 | 5.139 s | 0 | none | 无编号包 | 2026-09-07 09:30，U0089 | 正文一致，邀请函 U0024 写 2028-09-07 09:30 |

[既有项目只读对照](../../tests/fixtures/f0/known.json) · [副本摘要、字数和扫描明细](../../tests/fixtures/f0/matrix.json) · 题面 [邮储](../../tests/fixtures/f0/邮储法律法规.txt)、[撮合](../../tests/fixtures/f0/XX银行撮合.txt)、[上海](../../tests/fixtures/f0/上海银行.txt)、[嘉兴](../../tests/fixtures/f0/嘉兴.txt)、[浦发](../../tests/fixtures/f0/P2浦发.txt)。最终代码在相同副本上重建题面并核对原答，五组结果一致，未再次请求模型。单包样本均未显式编号，用 `none` 表示整体投标。`single` 表示原文明确给出一个编号包。

## 实现与边界

- 单独放在 [bid/create_recognition.py](../../bid/create_recognition.py)，让题面选择、答卷校验和差异处理与 [lots.py](../../bid/lots.py) 的文件切分分开。复用扫描返回的原文单元、父原文位置和 wiki 规则。未改变分节、归属、去重或排序规则。
- 取每个活动文件开头的“标题范围”单元（本次为 6）、标题，以及正文或表头含包称谓、编号字段、预算字段、截止、递交、开标的单元和同文件前后各一个。前附表也按行处理，命中表头后纳入下方数据行。按完整单元装入 20000 字符上限，优先保留命中包号或完整时间的关键行，再取开头和标题、表格行、其他命中行、相邻行。超出剩余空间的单元整条跳过，最后按原文顺序输出。编号为父原文位置，独立于选包后重新编号的子项目。
- 模型逐行提供 kind、包候选和递交截止。分册、转包限制和采购明细不算标项。包号沿用手动补包的 1 至 6 位正整数或单个大写字母，拒绝重复。核对只允许题内编号，原文需命中扫描可识别的包号、独立表格编号或包名。每条采信依据绑定文件、位置和该单元全文。截止时间统一全半角、方括号和中英文日期分隔符，按有效日历日期及小时、分钟比对。找不到可答“递交截止 | 无”。原文同时有多个日期时，程序只证明所引时间存在，正文优先由题面要求，页面可点开核对。
- `none`、`single`、`multiple` 分别对应 0、1、至少 2 个包。`uncertain` 允许列出有依据的候选，页面要求显式勾选确认，后端也检查。包号差异按仅程序、仅模型分别列出。相关分节清空归属，未逐项指定前不能确认。用户可补录模型侧的数字或字母包号，或将程序误认包的全部内容改归其他包或共用。模型不切分原文。
- [宿主](../bidflow/host/recognition.js)沿用 qwen 通道和共享并发名额，无项目 lease。空正文、截断、核对不通过最多重问一次。通道不可用或重问仍失败时明确显示“未能识别，按程序结果继续”，投标日期留空可填。答卷随有序上传令牌保留，调整和确认时基于未调整的扫描重新核对，客户端不能传入替换答卷。
- 父项目 `lots.json` 已经保存包清单、归属和所选包，在同一份文件的 `recognition` 保存各轮答卷、核对结论、差异、截止时间和引用。`recognition.pending` 记录初始分歧涉及的分节，顶层 `pending` 表示当前未解决项。用户填写的 `bidDate` 单独保存，并写到所投项目的 `bidder.md`。① facts 保持原逻辑，未做分册识别。
- F1 对话框尚未接入，在现有新建页增加投标日期。建项前没有项目会话，右侧复用预览面板，按扫描单元序号高亮定位解析后的原文，未进行 Word 版式或页码推算。[客户端入口](../preview/src/client-main.js) · [分包界面](../preview/src/FilePages.jsx) · [预览](../preview/src/PreviewPanel.tsx)

## 专用 DSH Web 验证

检查未发现运行中的专用实例，从仓库根目录执行一次 `./tests/dsh-web.command`，使用默认地址 `127.0.0.1:3080`。原件仅从 `tests/.dsh-web/workspace/F0/` 副本上传。首次尝试撮合时，DSH 的 OpenAI 兼容适配器因缺少 API key 在发出模型请求前返回失败。仅在专用测试实例为本地 qwen 临时加入非密钥占位值，完成后已移除。**当前专用环境恢复为未配置占位值的状态**，直接重测会进入失败提示。另用四段本地夹具验证此状态，模型答卷数为 0。未点击或批准权限弹窗。

- 多包项目 `F0·邮储` 上传六份副本，点开包名和截止时间，核对右侧高亮原文。仅投包 1，默认日期 2026-01-27。[读取中](../../tests/fixtures/f0/web/邮储法律法规-读取.png) · [识别及日期](../../tests/fixtures/f0/web/邮储法律法规-识别.png) · [包名依据](../../tests/fixtures/f0/web/邮储法律法规-包依据.png) · [截止依据](../../tests/fixtures/f0/web/邮储法律法规-截止依据.png) · [选包](../../tests/fixtures/f0/web/邮储法律法规-选包.png) · [建项回执](../../tests/fixtures/f0/邮储法律法规-confirmed.json)
- 单包项目 `F0·上海银行` 按整项目投标。默认日期 2026-09-22，手改为 2026-09-21，保存后截止时间仍为 2026-09-22 14:00。[默认日期](../../tests/fixtures/f0/web/上海银行-识别.png) · [截止依据](../../tests/fixtures/f0/web/上海银行-截止依据.png) · [改期](../../tests/fixtures/f0/web/上海银行-改期.png) · [建项回执](../../tests/fixtures/f0/上海银行-confirmed.json)
- 五组自然识别均无分歧。嘉兴在识别后人工增加两包并重新分包，看到 8 处待定及禁用的确认按钮，未创建项目。程序与模型有差异的情形由固定答卷测试覆盖。[嘉兴原结果](../../tests/fixtures/f0/web/嘉兴-识别.png) · [人工补包后的待定提示](../../tests/fixtures/f0/web/嘉兴-人工补包.png) · [通道失败及空日期](../../tests/fixtures/f0/web/通道未配置-识别.png) · [失败记录](../../tests/fixtures/f0/通道未配置.json)
- [浏览器记录脚本](../../tests/fixtures/f0/web.mjs)将确认请求送到真实 DSH，在收到 `confirmLots` 回执后关闭页面，避免“创建并开始”继续创建会话和调用 `start`。核对两份父项目答卷和投标日期，运行意图均为 paused，事件仅 parse，后续 18 步均在等待。[停止位置核对](../../tests/fixtures/f0/stopped.json)

## 定向测试与构建

在仓库根目录执行，临时目录设在专用副本内。宿主的资料库会话测试原本假定其临时目录位于仓库外。用测试入口已有的 `BIDFLOW_TEST_REPO` 指向工作区内临时的仓库路径链接，保留原断言，测试后已清理链接。

```sh
export WS="$PWD/tests/.dsh-web/workspace"
export TMPDIR="$WS/F0/tmp" PYTHONDONTWRITEBYTECODE=1
export BIDFLOW_PROJECTS="$WS/F0" BIDFLOW_WIKI="$WS/wiki" BIDFLOW_EVAL="$WS/eval"
export BIDFLOW_LIBRARY="$WS/library" BIDFLOW_PENDING="$WS/pending"
.venv/bin/python -m unittest discover -s tests -p test_files_lots.py -v
node plugin/preview/build.mjs
ln -s "$PWD" "$WS/F0/repo"
BIDFLOW_TEST_REPO="$WS/F0/repo" node --test --test-name-pattern='建项识别|多文件分包|旧格式魔数|上传创建|企业资料库 RPC' plugin/bidflow/test/host.test.mjs
unlink "$WS/F0/repo"
node --test --test-name-pattern='新建、改归属|预览按格式' plugin/bidflow/test/client.test.mjs
```

| 项目 | 实际输出 |
|---|---|
| [Python](../../tests/fixtures/f0/py.log) | Ran 24 tests in 1.911s，OK |
| [宿主](../../tests/fixtures/f0/host.log) | tests 6，pass 6，fail 0 |
| [客户端](../../tests/fixtures/f0/client.log) | tests 2，pass 2，fail 0 |
| 构建 | 已生成插件客户端（13,871,129 字节） |

未运行 suites.sh 或全流程。测试、截图和原始证据仅在本地，未提交 Git。
