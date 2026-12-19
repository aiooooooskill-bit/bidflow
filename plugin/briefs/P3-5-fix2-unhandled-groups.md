# P3-5 fix2：⑥ 未处理的缺件组提交时提示，并按“留空并批注”写进 Word

工作目录 `/Users/ooo/Documents/AIwork/bidflow`。规则同 `plugin/briefs/P3-5-review-assemble-volumes.md`（含末尾 DSH 0.3.0 适配要求）、`P3-5-NOTES.md`。不改 `projects/`、`library/` 真实数据，测试用副本。界面文字与 NOTES 用简体中文。不保留兼容层。

## 问题（桌面验收实测）

在副本“验收上海”⑥ 页，6 组不满足里只处理了 2 组（一组“让 AI 回写”，一组默认“留空并批注”），另外 4 组保持默认“上传到资料库”“从资料库选业绩”，以及记录为“随人员一起补”，然后点“提交处理结果，开始回写”：

- 页面没有任何提示，直接开始回写。
- 终稿 Word 里这 4 组共 14 条不满足没有任何批注。`assemble._review_comments` 只给有效处理方式为“留空并批注”的组加批注；`review.selected` 只回写“让 AI 回写”或 `provided` 的组。
- ⑦ 页的检查项也不提这些组。投标人看 Word 完全不知道缺这些材料。

## 用户的决定

提交时提示，确认后把未处理的组按“留空并批注”写进 Word。

## 怎么做

1. **“未处理”的定义（引擎一处判定，前后端共用）**：组的有效处理方式（`action` 优先，否则组的默认 `method`）不是“让 AI 回写”也不是“留空并批注”，且 `action.provided` 不为真。也就是：没上传证件的“上传到资料库”、没选业绩的“从资料库选业绩”、以及“随人员一起补”（证件复印件只能在 Word 里附，⑤ 补人员信息不会附上证件）。
2. **引擎**：
   - `bin/bid review` / Host `review` 的返回加 `unhandled`：未处理组的 id 列表（按页面组顺序）。
   - `pass_gate` 在关口 6 `confirmed` 时，把所有未处理组写成 `{"method": "留空并批注", "provided": false}`，与手动选“留空并批注”同一存储（`out/review-actions.json`），并按现有口径记人工样本（`interpret.record(pr, 'group', ...)`）。这样 CLI 直接 `gate 6 --confirm` 也得到同样结果，合册时这些组在对应章标题上加“留空并批注：……”批注，复审范围不变。
   - 关口 6 `skipped`（跳过审查直接合册）不做这一转换，保持现状。
3. **前端 ⑥ 页**（`plugin/preview/src/DeliveryPages.jsx`）：点“提交处理结果，开始回写”时，若 `unhandled` 非空，先弹确认框，复用 ⑦ “还有 N 项没勾，仍然确认？”同一个 `LibraryDialog` 样式：
   - 标题：`还有 N 组没处理，提交后按“留空并批注”写进 Word。`
   - 正文列出这些组的“缺什么”标题（多于 5 组时列前 5 组 + “等 N 组”）。
   - 按钮：“取消”“仍然提交”。取消不做任何事；仍然提交走原有提交流程（由引擎完成转换，前端不逐组调用 `reviewAction`）。
   - `unhandled` 为空时行为不变，直接提交。
   - 文案放 `delivery-locale.js`。
4. 顶栏和页脚两处“提交”按钮行为一致。

## 测试

- 引擎（上海银行副本或夹具）：`unhandled` 计算覆盖五种处理方式、`provided`、`action` 覆盖默认 `method`；关口 6 确认后未处理组变为“留空并批注”、样本有记录；合册后对应章标题有批注，条目编号齐全；`skipped` 不转换；已处理的组不被改动；重复确认幂等。
- 前端：有未处理组时出现确认框，文案与组名正确；取消不调用 `gate`；仍然提交调用一次 `gate`；无未处理组时不弹框。
- `.venv/bin/python -m unittest discover -s tests`；`plugin/bidflow` 下 `node --test test/host.test.mjs`、`node --test test/client.test.mjs`；`plugin/preview` 下 `npm run build`。测试前后对真实 `projects/`、`library/` 做路径与 SHA-256 核对。

## 交付

在 `plugin/briefs/P3-5-NOTES.md` 末尾追加 “fix2” 小节：判定规则、改动文件、测试结果。不安装插件、不重启 DSH、不提交 Git。
