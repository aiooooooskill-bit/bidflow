# LoRA 可行性探针（K-LoRA-0）

2026-12-19 用户决定先做探针。这是一次实验，**不进产品**：不改 `bid/`、`plugin/bidflow/` 的代码，也不改 wiki。

## 目的

回答三个问题，用证据说明：

1. 能不能在本机（M5 Pro，48GB 统一内存）给 Qwen4-35B-A3B 训练 LoRA，要多长时间，峰值内存多少。
2. 训练出的适配器用 `splash serve --lora DIR` 挂到现在部署的 `ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF:IQ3_XXS` 上，能不能加载，有没有效果。这里训练和部署用的量化不同。
3. 用现有样本量（只做“逐段标注 label”这一步），标注评测的指标会不会稳定变化。

## 已知事实

- Splash 1.8.2（`/opt/homebrew/Cellar/splash/1.8.2`）：`splash serve --lora DIR` 接受本地 **PEFT 格式** 的 LoRA 适配器目录，在运行时加载，不改动模型权重。当前服务进程用 `--model ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF:IQ3_XXS --port 8000 --max-context=524288 --state-format=bf16 --max-cache-disk=0` 启动，命令行用 `ps aux | grep splash` 查看。
- 模型是混合专家结构（总参数 35B，每次激活约 3B），部署的是约 3 位的 GGUF 量化，不能直接用来训练。训练需要另外准备可训练的权重，比如 HF 上的 bf16 权重或 MLX 4 位量化版本。适配器的模块名必须和 Splash 加载 PEFT 时的期望对得上。
- 训练数据来自“一同成长”的导出（`bid/growth.py` 的 `export`，生成 jsonl 格式的题目和答案），这里只取 label 步骤的样本。人工修正样本在 `projects/*/samples/human.jsonl`，数量很少（正式项目每个约 9～17 条）。
- 评测：`eval/label_eval.py`。金标是 `eval/label/上海银行.json`（调优集）和 `eval/label/嘉兴.json`（验证集），用法见 `eval/README.md`。同一配置跑两次，约有 8～9% 的单元标注不一样，所以只认两次都稳定出现的差异。

## 步骤

### 0. 先查清楚，不动机器

- 查 Splash 的 `--lora` 实现（`libexec/server/serve_options.py`、`server.py`）：
  - 支持哪些目标模块（只有注意力层，还是也包括专家层和路由层）；
  - 对 rank、dtype、`adapter_config.json` 有什么要求；
  - 量化后的 GGUF 能不能挂 bf16 训练出的适配器。
- 选训练工具：先查本机已有的（`.venv`、`pypkg3`、`.pylibs`），比如 mlx-lm 或 peft，看它们能否训练 Qwen4 MoE、能否导出 PEFT 格式。没有合适的再提议安装一个成熟库。
- 确定训练用的权重：HF 仓库名、精度、体积，以及本机内存够不够。
- **把这一步的结论写进本文件末尾“结果”一节，然后停下。** 下一步要下载权重（几十 GB）或安装依赖，都必须先把文件名、来源、大小报给用户，用户同意后才继续。

### 1. 数据

- 从项目中导出 label 步骤的样本，题目和答案的格式和线上出题保持一致。
- **防泄漏**：训练集里不能出现 上海银行、嘉兴，也不能出现它们的复制项目（冒烟类项目要逐个查来源，查 `meta.json` 等记录）。如果去掉之后可用样本太少，如实记下数量，照样完成探针。
- 记录样本条数，以及其中“人工修正”和“AI 通过核对”各占多少。

### 2. 训练

- 用小 rank，epoch 数从少开始，先跑通流程，不追求效果。记录耗时、峰值内存、loss 曲线。
- 产出的 PEFT 目录放在 `tests/lora-probe/adapter/`。

### 3. 挂载与评测

- 评测要停掉 8000 端口上的 Splash，改用相同参数加 `--lora` 重启。**停服前必须先问用户**，因为这时 bidflow 用不了模型。探针结束后，按原来的参数恢复，并核对 `/v1/models` 已恢复正常。
- 不在其他端口另起一个 Splash：内存放不下两个 35B 模型。
- 先用 1～2 道 label 题冒烟，确认适配器已经加载，而且输出格式没坏。
- 正式评测：
  - 基线：用当前已有的最近一次基线，或者不带 LoRA 跑 2 次 上海银行。
  - 带 LoRA：跑 2 次 上海银行、1 次 嘉兴。
  - `--save` 的标签一律用 `lora-probe-…` 开头。

## 产出

在本文件末尾“结果”一节写清：

- 环境与工具版本；
- 数据条数和防泄漏怎么做的；
- 训练耗时和峰值内存；
- 能否加载；
- 指标对比表：一致率，以及废标、资格、评分各自的召回率和精度，基线和 LoRA 各跑两次；
- 只列两次都稳定出现的变化；
- 结论：LoRA 外环要不要提前，还是继续只导出数据，并说明原因。

## 结果

### 步骤 0 · 2026-12-19 · 待审核

**建议先批准整理数据，暂缓下载和停服。** 当前导出范围内能训练的 label 只有 **31 条**，全来自 `P2浦发`，人工修正 0 条。Splash 支持同一基模的 BF16 LoRA 挂到量化 GGUF。主要风险在训练端，保留全文后每题约 3.1 万至 3.4 万 token，48 GiB 不宜直接跑 MLX-LM 默认训练。即使跑通，单项目样本也只适合验证链路，暂不足以决定提前引入 LoRA。

本机为 Apple M5 Pro、48 GiB 统一内存、macOS 27.0、项目 Python 3.13.13。只读核对了项目、代码、已装模型的文件头和上游资料。未导出、下载权重、安装、训练、挂载或评测，未向模型发请求，`127.0.0.1:8000` 原服务保持运行。训练耗时、峰值、loss、实际加载和指标变化均待测。

#### 1. 样本与防泄漏

按 [growth.py](../../bid/growth.py#L339) 的 `cohort()`、`ProjectSamples.rows()` 和 [project_dataset()](../../bid/evaluation.py#L32) 只读计数。每条是一个通过核对且有题有答的批次，按 `step=label` 和最终 `source` 统计。人工修改合入原题时只计一次。未调用会写文件的 `export()`。

| 统计范围 | label 条数 | 说明 |
|---|---:|---|
| `projects/` 下 27 个项目 | 1,344 | `tune` 88、`validation` 60、`unused` 1,196。全部为 AI 通过核对 |
| 排除评测原项目及同源复制后 | 409 | 扣上海银行 57、嘉兴 60、测B上海 4、11 个冒烟项目各 74，共扣 935 |
| 再排除两个高度重合的分包 | 250 | 扣 `XX银行撮合 · 包1` 80、`包2` 79。余数含 219 条 `unused`，仍有同源重复 |
| **现行导出范围** | **88 → 31** | `export` 只取 `tune`。上海银行 57、P2浦发 31。去掉上海银行后只剩 31 条互异题答，AI 31、人工 0 |

- 逐项目核对 `meta.json`、父子包关系、`source/` 内源文件的完整 SHA-256 及 `parse/units.jsonl`。上海银行源文件摘要前 12 位为 `8400f255ccc3`，`测B上海`、`冒烟·L3-1`、`冒烟·L3-1b` 至 `L3-1g`、`冒烟·L3-W`、`冒烟·L3-W2`、`冒烟·无⑥`、`冒烟·模拟` 全部匹配。嘉兴为 `370384f552ea`，未发现同源副本。
- `XX银行撮合` 两包的源文件及项目编号不同，但正文明确提到上海银行。去空白后与上海银行按顺序比对，两包各有连续 298 个完全相同的单元。按高泄漏风险排除，未把它们认定为完全复制。
- 下一步建议只允许 `P2浦发`（源文件 `f414c878b53a…`），先筛项目再取题。它与两套评测材料没有相同的去空白后超过 35 字的单元，31 条题答和全文均未命中两个评测项目名。其 `human.jsonl` 的 17 条修改都属其他步骤。保留 `parts()` 生成的全文、题目两条 user 消息和一条 assistant 答案，不更改项目用途。

#### 2. Splash 1.8.2 的加载边界

本机 `libexec/release.json` 对应 `dc47951c3e2b`。`server/serve_options.py` 与 `server/server.py` 处理的 `--loop-adapter` 是另一种适配器。`--lora DIR` 由 `install/launcher.py`（约 510、870 行）接收，`install/local.py` 的 `_lora_files`、`_from_installation` 将两个文件纳入模型目录，原生引擎启动时校验。[版本文档](https://github.com/incoai/splash/blob/1.8.2/docs/models.md#lora-adapters) · [配置校验](https://github.com/incoai/splash/blob/1.8.2/runtime/model/ModelDescriptor.mm#L1564-L1661) · [模块与形状校验](https://github.com/incoai/splash/blob/1.8.2/runtime/model/LoraAdapter.cpp#L147-L224)

| 目标 | 本机 Qwen4-35B-A3B 的支持情况 |
|---|---|
| 全注意力 | `self_attn.{q_proj,k_proj,v_proj,o_proj}`。本机 GGUF 头显示主干零起算第 3、7、…、39 层，共 10 层 |
| 线性注意力 GDN | 其余 30 层，`linear_attn.{in_proj_qkv,in_proj_z,in_proj_b,in_proj_a,out_proj}`，按原始模块名保存 |
| 共享专家 | 当前非循环、单切片布局支持 `mlp.shared_expert.{gate_proj,up_proj,down_proj}`，运行时另做 GPU 计算 |
| 路由专家与门控 | 不支持 `mlp.experts`、`switch_mlp`、`target_parameters`、路由器 `mlp.gate` 或 `mlp.shared_expert_gate`。共享专家内部的 `gate_proj` 与路由器用途不同 |
| 其他 | 支持 `lm_head`。`mlp.{gate_proj,up_proj,down_proj}` 仅适用于稠密 FFN，本机 40 个主干层均为 MoE。索引器、视觉塔、MTP 均不在可更新范围 |

- `adapter_config.json` 必须有 `peft_type="LORA"`、整数 `r=1…256` 和有限正数 `lora_alpha`。默认缩放为 `alpha/r`，`use_rslora=true` 时为 `alpha/√r`。可用 `rank_pattern`、`alpha_pattern` 分模块覆盖，匹配冲突会拒载。引擎内部把 rank 补齐到 32 的倍数，文件可用 8。`target_modules` 可记录选择，加载以实际张量为准。用 `bias="none"`，关闭 DoRA、额外偏置、`fan_in_fan_out`、`modules_to_save` 等。省略 `init_lora_weights` 或用布尔值。会改写基模的初始化须先转换成标准增量。
- `adapter_model.safetensors` 中每个模块必须恰有一对有限值二维矩阵，`.lora_A.weight` 为 `[r,in]`，`.lora_B.weight` 为 `[out,r]`，可用 F32、F16、BF16。可带 `base_model.model.` 前缀，后接 `layers.N.`、`model.layers.N.` 或 `model.language_model.layers.N.` 与模块名，词表头单用 `lm_head`。多余、缺失、重名或尺寸不符会拒绝整个适配器。
- **同一原模型的 BF16 训练适配器可以挂 GGUF。** [Splash 的计算方式](https://github.com/incoai/splash/blob/1.8.2/docs/internals.md#lora-updates)保留量化基重，另以 BF16 存 A、B，计算 `Wx + scale × B(Ax)`。本机 [IQ3_XXS](https://huggingface.co/ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF/tree/5ad37d0645bfce69cab202c1077fad1243e25bed) 与下述 MLX 版均源于 `Qwen/Qwen4-35B-A3B`。**MLX 4 位训练再跨到 IQ3_XXS** 还会叠加不同的量化误差，加载成功、非零更新及效果要分别验证。`--state-format=bf16` 不能证明适配器兼容。

#### 3. 训练工具、权重和 48 GiB 限制

`.venv`、`pypkg3`、`.pylibs` 均未装 MLX、MLX-LM、PyTorch、Hugging Face Transformers 或 PEFT。后两处的 `onnxruntime/transformers` 是 ONNX 工具。Splash 自带 Transformers 5.15.1、Tokenizers 0.22.2 和 Safetensors 0.8.0，也缺训练后端。三个项目环境均无法直接训练此 MoE 或导出所需 PEFT。

**候选为 MLX-LM，需实验分支。** [PyPI 最新正式版 0.32.2](https://github.com/ml-explore/mlx-lm/tree/v0.32.2/mlx_lm/models) 没有 Qwen4 实现。模型卡指定的 [PR #2140](https://github.com/ml-explore/mlx-lm/pull/2140) 尚未合并，拟固定 `27402086c3bb`，其[模型映射](https://github.com/ml-explore/mlx-lm/blob/27402086c3bb87b3cdcf0a1a88ea14c33b017854/mlx_lm/models/__init__.py)将 `qwen4_moe` 指向 `qwen4_exp`。[LoRA 工具](https://github.com/ml-explore/mlx-lm/blob/27402086c3bb87b3cdcf0a1a88ea14c33b017854/mlx_lm/tuner/utils.py#L46-L126)可选量化线性层，[MLX 0.32.5](https://github.com/ml-explore/mlx/blob/v0.32.5/mlx/primitives.cpp#L3845-L3917) 可对冻结的量化专家输入反传。上游只给出推理验证，本机训练尚未跑通。

[MLX-LM 原生输出](https://github.com/ml-explore/mlx-lm/blob/27402086c3bb87b3cdcf0a1a88ea14c33b017854/mlx_lm/lora.py#L270-L275)为 `adapters.safetensors` 和自己的 `adapter_config.json`，不能直接挂载。建议仅选第 39 层 `self_attn.o_proj`，`r=8`、`scale=2`，冻结其他参数。按 [LoRALinear](https://github.com/ml-explore/mlx-lm/blob/27402086c3bb87b3cdcf0a1a88ea14c33b017854/mlx_lm/tuner/lora.py#L84-L98) 将 `lora_a`、`lora_b` 分别转置，改用 PEFT 键名及配置 `lora_alpha=16`。本机 GGUF 头与 [MLX 层定义](https://github.com/ml-explore/mlx-lm/blob/27402086c3bb87b3cdcf0a1a88ea14c33b017854/mlx_lm/models/qwen4_exp/layers.py#L319-L332) 对应输入 4,096、输出 2,048，故 A 为 `[8,4096]`，B 为 `[2048,8]`，BF16 净载荷 96 KiB。转换后先核对同一输入的增量和缩放。

| 权重来源 | 文件与精度 | 仅权重体积 | 判断 |
|---|---|---:|---|
| [Qwen/Qwen4-35B-A3B](https://huggingface.co/Qwen/Qwen4-35B-A3B/tree/c93e56b88723044caa5fb44d752795e41f7a0cc8) | `model-00001-of-00033.safetensors` 至 `00033`，BF16 为主 | 113.65 GB（105.84 GiB） | 放不下。除 35B 主干，还有约 20B n-gram 嵌入和 2B MTP，不能按每次激活 3B 估算 |
| [mlx-community/Qwen4-35B-A3B-4bit-text](https://huggingface.co/mlx-community/Qwen4-35B-A3B-4bit-text/tree/a273992c21ffb7ce7fdfd67c360a6497d5bb364f) | 7 个分片，4 位 affine、组大小 64，路由器 BF16，保留 n-gram，去掉视觉和 MTP | 31.26 GB（29.11 GiB） | 只选此版。权重可放下，[模型卡](https://huggingface.co/mlx-community/Qwen4-35B-A3B-4bit-text)所报约 32 GB 是短推理峰值 |

用已装 GGUF 的本地分词器对 31 条的全文、题、答分别计数再相加，未加聊天模板。共享全文 **29,732 token**，单条合计 **30,957～33,801 token**。[默认训练器](https://github.com/ml-explore/mlx-lm/blob/27402086c3bb87b3cdcf0a1a88ea14c33b017854/mlx_lm/tuner/trainer.py#L88-L169)从头保留 [2,048 token](https://github.com/ml-explore/mlx-lm/blob/27402086c3bb87b3cdcf0a1a88ea14c33b017854/mlx_lm/lora.py)，会截掉整段答案。若直接放宽长度，batch 1、词表 248,320 时，单份全序列 BF16 logits 已约 14.3～15.6 GiB，加权重约 43.4～44.7 GiB，尚缺系统、激活、注意力掩码、梯度及临时缓冲的空间。仅屏蔽提示词损失仍会计算全序列 logits。

**建议只在获批后尝试一条完整题。** 分块处理冻结的全文和题目，保留上下文缓存，只为预测答案的位置计算词表输出和损失。先验证答案未截断、梯度非零、更新有效，记录峰值后再决定是否跑完整 31 条。该方案需探针脚本，能否在 48 GiB 内完成仍未知。当前 Splash 的 GGUF 主文件与 n-gram 文件合计约 37.30 GB，文件大小不等于常驻内存，不建议与训练并行。

#### 4. 待批准的操作与影响

1. **下一步仅建议批准步骤 1。** 在已被 Git 忽略的 `tests/lora-probe/` 内写筛选脚本和 `train.jsonl`。按现有导出格式估算 4,419,089 字节，含项目全文，仅本地保存。只取上述 31 条，不改项目、金标、library、wiki 或产品代码，不需停服。
2. **另行批准安装。** 仅在 `tests/lora-probe/` 内建隔离环境和缓存。从 [GitHub 固定提交](https://github.com/ml-explore/mlx-lm/tree/27402086c3bb87b3cdcf0a1a88ea14c33b017854)取 `mlx-lm-27402086c3bb87b3cdcf0a1a88ea14c33b017854.tar.gz`，源码树文件共 3.27 MB，服务器未声明压缩包长度。拟用 [PyPI](https://pypi.org/project/mlx/0.32.5/) 的 MLX 0.32.5 及下列依赖，37 个 wheel 合计 117.77 MB，解压和构建另占空间。清单依据发布元数据估算，未执行安装解析。若需额外包，先补报。
3. **另行批准下载。** 只取上表 MLX 纯文本仓库固定版本 `a273992c21ff` 的下列 15 个文件，共 **31,285,898,908 字节**，存入 `tests/lora-probe/weights/`。不下载 BF16 原版，不覆盖部署权重。
4. **停服及恢复须单独确认时间窗口。** 训练前建议先释放原 Splash 占用，期间 bidflow 无法用模型。训练进程退出后才能在原 `127.0.0.1:8000` 上按原参数加载 `tests/lora-probe/adapter/`，验证后去掉 `--lora` 恢复并核对 `/v1/models`。不另起端口。后续只做 label，上海银行调优、嘉兴只验证，`--save` 标签限定 `lora-probe-…`，仅在 `eval/runs/` 新增结果。按 [评测说明](../../eval/README.md) 单跑嘉兴只能作观察，不能据此认定稳定变化。

<details>
<summary>拟下载的 MLX 模型文件及大小（字节，来自 Hugging Face 仓库清单）</summary>

```text
chat_template.jinja                                            11897
config.json                                                     4273
generation_config.json                                           201
merges.txt                                                   3600846
model-00001-of-00007.safetensors                          4840536296
model-00002-of-00007.safetensors                          5040107375
model-00003-of-00007.safetensors                          5309039490
model-00004-of-00007.safetensors                          5269865294
model-00005-of-00007.safetensors                          5266925558
model-00006-of-00007.safetensors                          5249237216
model-00007-of-00007.safetensors                           286064946
model.safetensors.index.json                                  220793
tokenizer.json                                              13305274
tokenizer_config.json                                           8645
vocab.json                                                   6970804
```

</details>

<details>
<summary>拟用的 PyPI 文件及大小（字节，按 CPython 3.13、macOS arm64 筛选，含构建依赖）</summary>

```text
annotated_doc-0.0.5-py3-none-any.whl                            5302
anyio-4.14.2-py3-none-any.whl                                 125813
certifi-2026.10.19-py3-none-any.whl                           136464
click-8.4.2-py3-none-any.whl                                  119243
filelock-4.3.0-py3-none-any.whl                               244553
fsspec-2026.7.0-py3-none-any.whl                              206583
h11-0.16.0-py3-none-any.whl                                    37515
hf_xet-1.6.0-cp38-abi3-macosx_11_0_arm64.whl                 3876287
httpcore-1.0.9-py3-none-any.whl                                78784
httpx-0.28.1-py3-none-any.whl                                  73517
huggingface_hub-1.28.0-py3-none-any.whl                       793202
idna-3.19-py3-none-any.whl                                     68550
jinja2-3.1.6-py3-none-any.whl                                 134899
markdown_it_py-4.2.0-py3-none-any.whl                          91687
markupsafe-3.0.3-cp313-cp313-macosx_11_0_arm64.whl             12029
mdurl-0.1.2-py3-none-any.whl                                    9979
mlx-0.32.5-cp313-cp313-macosx_27_0_arm64.whl                  672090
mlx_metal-0.32.5-py3-none-macosx_27_0_arm64.whl             80312622
numpy-2.5.2-cp313-cp313-macosx_14_0_arm64.whl                5343880
packaging-26.3-py3-none-any.whl                               129956
pillow-13.0.0-cp313-cp313-macosx_11_0_arm64.whl              4852187
protobuf-7.37.0-cp310-abi3-macosx_10_9_universal2.whl         486514
pygments-2.21.0-py3-none-any.whl                             1250147
pyyaml-6.0.3-cp313-cp313-macosx_11_0_arm64.whl                173252
regex-2026.7.19-cp313-cp313-macosx_11_0_arm64.whl             291832
rich-15.0.0-py3-none-any.whl                                  310654
safetensors-0.8.0-cp310-abi3-macosx_11_0_arm64.whl            484562
sentencepiece-0.2.3-cp313-cp313-macosx_11_0_arm64.whl        1426935
setuptools-84.2.1-py3-none-any.whl                            876263
setuptools_scm-10.3.4-py3-none-any.whl                         33366
shellingham-1.5.4-py2.py3-none-any.whl                          9755
tokenizers-0.22.2-cp39-abi3-macosx_11_0_arm64.whl            2981472
tqdm-4.70.0-py3-none-any.whl                                   80184
transformers-5.15.1-py3-none-any.whl                        11749582
typer-0.27.1-py3-none-any.whl                                 122874
typing_extensions-4.16.0-py3-none-any.whl                      45571
vcs_versioning-2.6.0-py3-none-any.whl                         123154
```

</details>

## 用户决定（2026-12-19，审核步骤 0 后）

- **只做挂载测试，做完探针就收尾。** 步骤 1～3（整理数据、安装 mlx-lm、下载 31GB 权重、训练、指标评测）全部暂缓，不执行。
- 暂缓的理由：能用的 label 样本只有 31 条，全是 AI 自己的答案，人工修正 0 条，评测结果可以预判；本机训练要依赖尚未合并的 mlx-lm 分支和自写的分块训练脚本，代价大，结论保鲜期又短。
- 满足以下任一条件时，再重启训练探针：非评测项目的人工修正 label 样本达到几百条；或 mlx-lm 正式版支持 Qwen4。
- 给后续 RSI 设计（R2 金标自增）的输入：现在的训练数据导出只取调优集，而上海银行既是调优集又是评测金标，训练数据会混进评测集。以后评测集和训练数据必须分开取。

## 步骤 0-b：合成适配器挂载测试（用户 2026-12-19 批准）

不下载、不安装、不训练，只回答“Splash 能不能挂上、挂上后是否真的生效”。

1. **造适配器**：用 Splash 自带的 Python（`/opt/homebrew/Cellar/splash/1.8.2/libexec/python/bin/python3`，已带 numpy 和 safetensors）写一个脚本，放在 `tests/lora-probe/`，按步骤 0 查到的 PEFT 规范生成两个目录：
   - `tests/lora-probe/adapter-zero/`：第 39 层 `self_attn.o_proj`，`r=8`、`lora_alpha=16`；A 用小随机值，**B 全为 0**。预期：能加载，输出和不挂时一致。
   - `tests/lora-probe/adapter-rand/`：在同一模块之外，再各加一个 `linear_attn.out_proj` 和一个 `mlp.shared_expert.down_proj`（层号自选，形状取自本机 GGUF 头），A、B 都用小随机值。预期：能加载，输出和不挂时有明显差别。
   - 键名、形状、dtype 和 `adapter_config.json` 严格按步骤 0 记录的校验规则写。
2. **停服前检查**：确认 bidflow 没有正在跑的模型任务（看测试实例和 `projects/` 里各项目 state 中有没有 active 的步骤），并记下当前 Splash 的完整启动命令行。
3. **基线**：在原服务上，用一道固定的短题（自编、不涉及项目数据），温度 0、单并发请求 2 次，记录输出。看两次是否一致，用来判断噪声大小。
4. **依次挂载**：停掉 8000 端口上的 Splash，用原参数加 `--lora tests/lora-probe/adapter-zero` 启动，等 `/v1/models` 就绪后用同一道题问 2 次；然后换成 `adapter-rand` 重复一遍。记录启动日志里和 LoRA 有关的行、启动耗时、常驻内存。
5. **恢复**：去掉 `--lora`，按原命令行重启，核对 `/v1/models` 和原来一致，再问一次基线题确认输出正常。不论前面成功还是失败，都必须恢复。
6. 不在其他端口另起 Splash；整个过程尽量控制在 30 分钟内。

### 0-b 产出

在下面“0-b 结果”一节写清：两个适配器的文件清单和键名；每次启动是否成功（失败的话贴原始报错）；基线、zero、rand 三组输出的比对（逐字一致或不一致）；启动耗时和内存；服务已恢复的证据；最后一句结论：挂载通路是否可用。

### 0-b 结果

（由执行者填写）
