# L2-fix4 · 授权代表独立名单

2026-12-15　[任务书](L2-fix4-agent-column.md)　[上轮记录](L2-fix3-NOTES.md)

资料库增加“授权代表”栏目，所有主体共用一张名单。公司档案保留法定代表人及其与营业执照的姓名核对。团队“人员”仍按主体管理，同一个人在两个栏目分别上传身份证，修改或删除一方不影响另一方。

## 数据和项目行为

- **名单**　首次登记时创建 `library/授权代表/_信息.json`，以 UUID 为键。每条记录包含 `id`、`role`、`contact`、`recognition`，没有 `owner` 或 `default`。`contact` 对应职务、手机、邮箱。姓名、公民身份号码、持证人、有效期至来自身份证锚点。法定代表人仍在 `library/代表证件/_信息.json`，按 `owner` 区分主体。快照分别返回 `agents` 与 `profiles[].legal`。
- **上传与核对**　上传正反面两张图片或一份双面 PDF。沿用“人员证件”识别，任务中的 `representative` 标明两个证件目录之一，`name` 传记录 UUID。扫描页保存 A、B 两份转写，有文字层的 PDF 直接取文。逐项核对通过后自动确认，有疑点时保留人工核对。原件与 `.全文.md` 放在对应索引旁，预览和下载时加水印。重新上传或删除时清除原件和全文，已过时的识别任务无法写回。
- **③ 预选**　项目 `meta.json` 中的 `representative` 保存项目主体标识 `owner`、人员 UUID `id`、证件识别版本 `version`，不抄姓名、身份证号或联系方式。只有确认③或确认换人时写入 `confirmed_at`（Unix 秒）。未手选时，按主体标识查询其他项目，限 `state.json` 中③仍为已确认的记录，按确认时间取最近一次。首次、最近一次未选人或人选已不可用时留空，不向前找其他人。切换主体重算预选，暂选和改日期都不影响其他项目。
- **③ 确认**　确认时核对页面所见的证件版本，避免两个项目先后确认导致人选悄悄改变。原人选或明确留空的决定保留在项目中。改职务、手机、邮箱不换人，下次取值读取本人最新资料。项目运行中、归档后或已确认终稿时不可换人。
- **停用和⑥**　删除、身份证过期、缺原件、尚未确认或姓名与持证人不一致时，不再使用这组资料。换证或重新人工保存证件后，原版本停用，须回③重新选择，防止新身份证属于另一人。已选记录保留在项目中，页面不预选替代者。⑥ 按使用位置提醒，即使正文没有代表占位也会提示人选已停用。只有联系方式或职务缺失时，仅对应字段保留占位。

## 改动文件

| 范围 | 文件 | 作用 |
| --- | --- | --- |
| 资料库 | `bid/credentials.py`、`bid/intake.py`、`bid/library_manage.py`、`bid/watermark.py` | 独立索引、证件路由、名单增删改、原件校验和水印 |
| 项目 | `bid/organization.py`、`bid/build.py`、`bid/delivery.py`、`bid/engine.py`、`bid/cli.py` | 预选、确认与版本校验、写作和合册取值、⑥ 提醒 |
| Host | `plugin/bidflow/host/` 下的 `library.js`、`projects.js`、`workflow.js` | 放行删除操作，将③所见版本传到确认命令 |
| 客户端 | `plugin/preview/src/` 下新增 `Representatives.jsx`，修改 `ProfilePage.jsx`、`LibraryPages.js`、`LibraryReview.jsx`、`library-locale.js`、`OrganizationPages.js`、`DeliveryPages.jsx`，重建 `plugin/bidflow/client.js` | 复用人员页布局与证件编辑器，名单及核对页不显示主体，更新③与⑥ |

## Wiki 拟改文字（待 Claude 发布）

[写作／已给出的值与占位](../../wiki/写作/已给出的值与占位.md) 第 19 行，将“初选本主体的默认授权代表，换人后整组随选中人切换。”替换为以下文字。已同步到本地测试夹具。

> ③ 从资料库“授权代表”名单选人，名单不绑定主体。预选本主体最近一次确认③的人选，首次投标或上次人选不可用时不预选。已确认的项目保持原人选。人员被删除或身份证失效时停用该人选，保留相关占位，⑥ 提醒回③重新选择。换人确认后整组随选中人切换。

## 测试结果

下列命令按表中顺序完成，前四项合计 **184 项通过**，无失败、跳过或取消。客户端测试读取的是本批新构建的文件，最后一步再次构建后 SHA-256 相同。

| 顺序 | 目录 | 命令 | 结果 |
| --- | --- | --- | --- |
| 1 | 根目录 | `.venv/bin/python -m unittest discover -s tests` | 129 项通过，含 7 项本批专项 |
| 2 | `plugin/bidflow` | `node --test test/host.test.mjs` | 36 项通过 |
| 3 | `plugin/bidflow` | `node --test test/client.test.mjs` | 16 项通过 |
| 4 | 根目录 | `node --test tests/review-unhandled.test.mjs` | 3 项通过 |
| 5 | `plugin/preview` | `npm run build` | 成功，`client.js` 为 13,847,898 字节，SHA-256 为 `9b643e7ae948c04434d50fb63649c3b9e8262787189a541e2bb432fcbb9411d2` |

- **名单和取值**　验证无主体也能登记、与同名团队成员互不影响、双路转写出现分歧时待确认、原件水印、重传清理和删除。两个主体可选同一人。分别验证首次留空、预选、切换主体、确认后换人、暂选不计入历史、明确空选、证件过期及原件缺失。删除已选人员后，姓名、身份证号、职务、手机、邮箱五处均保留占位并在⑥提示，重新确认可用人选后五处提示消失。
- **回归修正**　首次全量运行发现 Word 用例依赖“登记后自动选中”，比预期多出 14 处占位。改为先验证单独登记不影响项目，再设置运行前确认的③人选，保留原占位数和导出 Word 的断言。项目运行中试图换人被拒绝。既有本地客户端测试入口 `plugin/bidflow/test/client.test.mjs` 去掉旧页数和要求公司档案出现授权代表的过时匹配。新断言在 `tests/`，检查档案正文无授权代表、法定代表人仍与执照核对、导航另列名单。
- **补测**　`node --test tests/l2fix4-host.test.mjs tests/l2-host.test.mjs` 共 8 项通过，其中 7 项已包含在 Host 套件内。新增一项贯通 Host、CLI、③ 版本冲突拦截、确认和删除停用。`.venv/bin/python tests/l2fix4_pdf.py` 验证双页 PDF 上传、自动确认、核对与下载页数、原件字节不变及删除。离线运行 `node tests/l2fix4_ui.mjs` 和 `node tests/l2fix3_ui.mjs`，在 390、768、1120 像素宽度检查独立栏目、搜索、登记、改联系方式、换证、预览水印和翻页、换人、停用、空名单，以及档案建档和换照，未发现横向溢出或页面脚本错误。
- **范围**　使用临时工作区、测试图、模拟答卷及构建后的客户端，未调用真实模型评估识别准确率，未做已安装插件的线上验证。另调整本地 `tests/l2fix3_helpers.py`、`tests/test_l2fix3.py`、`tests/test_written.py` 和 `tests/fixtures/wiki/写作/已给出的值与占位.md`。新增专项在 `tests/test_l2fix4.py` 及上述本地脚本。测试文件、清单、截图和日志均由 Git 忽略。

## 真实目录核对

测试前后用 `tests/l2fix4_hash.py` 按相对路径排序，为每个文件计算 SHA-256，再用 `cmp` 逐份比对清单。**4,677 个文件的路径与 SHA-256 全部一致，427 个目录（含根目录）无增减。** 本地证据位于 `tests/fixtures/l2fix4/`，包括 `before-*.json`、`after-*.json`、测试日志和页面截图。

| 目录 | 文件数 | 目录数 | 前后相同的清单 SHA-256 |
| --- | ---: | ---: | --- |
| `projects/` | 4,282 | 381 | `4adc93443d79c3dc7b7a38908887ddb20136bfed4d6cb1a733cae79a756137c6` |
| `library/` | 332 | 32 | `9e9188eebf2f10793fd348ca1fb1d33f145209e7b4818b5a8f536d91b6e77099` |
| `wiki/` | 42 | 10 | `602a703bda6ffbe81612ab8302b87f5aac6099bbb292cfb715978f8f5e16ff3c` |
| `eval/` | 21 | 4 | `a144d85d902b63fbc438b39c988b76324adadee01ad40e6941c57d6a7a886047` |

真实资料库未发现旧授权代表记录，无待处理清单。真实 wiki 未发布改动。未访问任务书禁止的合同目录，未安装插件、重启 DSH 或提交 Git。未新增兼容层、迁移或回退逻辑。
