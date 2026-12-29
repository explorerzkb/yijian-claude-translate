# 语音、语境与翻译实测 · 2026-12-28

[返回进度](progress.md) · [早期客户端实验](results.md) · [后续离线验证](verification.md)

以下费用和模型输出对应 12 月 28 日单独授权的合成文本实验。后续本地改动未接入外部模型复测。

## 一、语音输入的使用场景

语音输入可能被分成多次粘贴、随后改口或补充。预译默认关闭；本地进程可以预热，不上传未提交的文字。以下实验采用合成输入。

## 二、上下文要给多少

同一句“这个库先别动”，不带背景时译为 library，数据库背景下译为 database，前端依赖背景下仍为 library。视频中的 clip 从夹子变为片段。移动端 sheet 只给界面设计主题仍被译为工作表，增加底部滑出面板这一条线索后译成了面板。另一组里 Git 的 remote 从遥控器变为远程仓库，螺纹场景的 pitch 由音高变为螺距，但“螺距太高”仍不如“螺距太大”自然。

新配置默认 `contextMode: "topic"`。只从已接受的用户消息中选取预设主题，最多延续两个短追问。当前句有相关歧义词时才附带一个固定英文标签。新话题、冲突、部分授权与撤回语句会跳过提示。输入看已接受的消息，回复按实际投递时的主题冻结。不会附上上一轮原文、工具结果或历史。旧配置缺省关闭，设 `"none"` 可关闭。没有自动学项目私有术语。完整前句仅用于独立合成对照。

## 三、真实 DeepSeek 与模拟宿主分开看

本轮真实网络只访问 [DeepSeek Chat Completions](https://api-docs.deepseek.com/api/create-chat-completion/)，使用非推理和 JSON。总计 253 个样本结果，含首次连通验证，实际 272 次请求，输入 67,121、输出 9,787 tokens。按[官方价格](https://api-docs.deepseek.com/quick_start/pricing/)高峰且缓存未命中估约 0.05734 美元，非账单。各次发送前的保守预留累计约 0.867 美元，低于实验预算 1 美元。未查询账户余额。

| 复测的 34 道合成题 | 进程内接口耗时中位数 | 输入 / 输出 tokens |
|---|---:|---:|
| deepseek-flash | 0.969 秒 | 8,954 / 1,477 |
| deepseek-v4-pro | 1.916 秒 | 8,852 / 1,647 |

建议保留 Flash 为默认。两款模型初测都没有翻译被误包进路径的改名动作。Pro 曾把有条件的同意说成未来一定会同意。修复切分、提示与部分意图检查后该组复测正确。结构通过无法证明语义正确，单次小样本和同题调优也无法推出普遍优劣。

同样 6 道题拆成独立进程的接口耗时中位数约 2.06 秒，同进程每题间隔 5.2 秒约 1.26 秒。进程启动、原生编辑器和界面重绘不在此计时中。长口述 narrative 一批 1 次约 1.40 秒，逐句双并发 5 次约 3.06 秒。当前保留批量方案。

## 四、复核入口

- [通用合成题](../bench/cases.mjs) 和 [口述题](../bench/spoken.mjs) 对应 [通用初测](synthetic/general-before.jsonl)、[口述初测](synthetic/speech-before.jsonl)、[通用复测](synthetic/general-after.jsonl) 和 [口述复测](synthetic/speech-after.jsonl)。
- [语境题](../bench/contexts.mjs) 对应 [18 题轮换三组](synthetic/context.jsonl) 和 [短线索复测及新增 8 题](synthetic/compact.jsonl)。其中部分题用于调整规则，小样本不作准确率排名。
- [逐句通用](synthetic/general-split.jsonl)、[逐句口述](synthetic/speech-split.jsonl)、[每题新进程](synthetic/flash-fresh.jsonl)、[间隔复用](synthetic/flash-paced.jsonl) 保留合成结果。首条单独连通检查未归档，耗时 3.053 秒，输入 188、输出 15 tokens。
- `node bench/measure.mjs` 默认离线预览。仅显式联网模式会调用真实接口。实验脚本不读取本地语料或正式客户端配置。
- `node bench/report.mjs` 只读本项目的合成归档，按题号对齐再计算。剔除文件尾的汇总行，共 252 个结果、271 次请求。加回未归档的连通测试后与上文一致。[逐对复核](quality.md)说明哪些句子仍可能改变任务含义。
