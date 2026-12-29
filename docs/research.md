# 开源研究与取舍

2026-12-28 核对候选代码、提交、许可与问题记录，12 月 29 日逐库复查 GitHub 返回的最近提交。11 个短版本号均匹配，见[完整提交号与时间](evidence/candidates.json)。下面的比较对应这些快照。原型后续变化和真实客户端数据见[验证记录](verification.md)。

## 先看人会被什么打断

打字时需要安全编辑，回车后需要知道任务是否真的发出，运行中插话需要保住先后关系，读答案时需要可预测的排版，授权时需要看清原始证据。最麻烦的不是偶尔看到英文，而是丢了一句“不要”、把旧稿交给模型，或把一条已执行的任务再发一次。

因此保留原生编辑器、排队和授权。只用一个 Mod，在提交点完成正文转换，写入点只观察已存行，绘制时才替换文本。用宿主自己的拒绝路径保留草稿，不模拟按键重发。默认不预译，避免私下把打了一半又删掉的文字送给外部服务。回复按可验证的完整块处理，短暂占位，失效后明确展示原文。可展开双语，默认不用两列。当前先解决正确性，流式长文仍有改进空间。

## 原始资料和候选

以下是本次下载的默认分支快照，括号为该快照可达提交数，不代表独立维护者或受欢迎程度。核对了提交日志、声明文件、关键钩子、测试目录及公开问题列表。没有找到能替代实际测试的独立长期横评。提交署名只用于估计维护集中度，不据此推断作者职业或可信度。未复制候选实现，比较脚本只读用户另外提供的固定版本。

| 候选与源码锚点 | 许可、基线与证据 | 判断 |
|---|---|---|
| [Interaction Translator 58a29a2](https://github.com/whiteCcinn/claude-interaction-translator/blob/58a29a2/plugins/interaction-translator/hooks/register.ts)（44） | MIT，作者验证基线 2.1.325。提交 907bb66 改保护内容，近期提交修短句、全角标点和条件问句。分段、显示和输入交接都有测试。 | 最有参考价值的是将输入、模型回答与显示语言分开。普通 composer 多在 append 替换，另解析 queued_command 和处理排队图片。交接失败会写入 INPUT_UNAVAILABLE。当前版本实测能在 submit 改正文，所以不接受这个替代消息风险。 |
| [Sermo e2cca9f](https://github.com/jhao0413/sermo/blob/e2cca9f/claude/sermo-translate/hooks/register.js)（27） | 未见根许可证，说明要求 2.1.287+。6fb14e6 修复失败取消，有脚本测试和独立 pi 实现。 | 段落保护、取消作用域和显示选项实用。turn.step 缓冲 thinking，且有临时文件诊断。这里不处理推理流，避免扩大外发范围或影响 Agent。 |
| [Bilingual View 92e972b](https://github.com/againest1/bilingual-view/blob/92e972b/plugins/bilingual-view/hooks/register.ts)（116） | MIT，另列第三方许可。要求 Mods，未见独立测试文件；提交几乎集中于一个署名。最近修复拆行查找和失败轮询。 | 输入拒绝、实际英文核对、选择框和手动重试值得保留。设置面板和持续轮询增加视觉或运行开销。 |
| [Claude ZH Translate 64716a9](https://github.com/kelisisuoer/claude-zh-translate/blob/64716a9/files/plugin/hooks/register.tsx)（10） | 根目录未见许可证，声明 2.1.287+。有测试与专用安装脚本，最近修跨会话配置。 | 术语表和历史恢复值得参考。输入翻译失败会提示后带英文回答要求放行原文，不合本项目约束。 |
| [CC Trans 7352da0](https://github.com/midagedev/cc-trans/blob/7352da0/hooks/register.tsx)（23） | MIT，使用 Mods；Markdown 和检测有测试。独立引擎适配，支持 OpenAI、命令和内置模型。[路径正则修复](https://github.com/midagedev/cc-trans/pull/1)。 | 700 ms 预译、稳定块和可见优先值得学。失败路径会 next(e)。实测对照关闭预译和模型回退，保留其原始钩子。 |
| [Claude Code Fanyi dea8e05](https://github.com/JrCx7scC/claude-code-fanyi/blob/dea8e05/hooks/register.js)（6） | MIT，2.1.287+，MCP 服务，Apple 或 API 引擎，有测试。[重绘重新排队问题](https://github.com/JrCx7scC/claude-code-fanyi/pull/1) 为公开 PR 描述，非本轮复现。 | 在原回复下轮询流式翻译，输入失败可放行。多一个常驻组件和图文重排不适合作为首版基础。 |
| [LinguaBridge 4d4c0d0](https://github.com/zchhaano/LinguaBridge/blob/4d4c0d0/plugins/linguabridge/hooks/register.mjs)（4） | MIT，macOS 预览，Python 3.10+、Ollama，作者估计本地模型下载约 37 GB。有 CLI 插件测试和 Linux 安装测试，未说明精确 CC 下限。 | 失败拒绝与本地进程边界清楚。汉字全拒会挡合法文件名。最终答复附注无法覆盖阶段性消息。 |
| [Session Translator 788de57](https://github.com/LeekJay/session-translator/blob/788de57/hooks/register.ts)（32） | MIT，说明提到 2.1.330，f638d81、9e4a08f 涉及持久化竞争与自定义回答。 | 借鉴 UUID 回显。它改写斜杠参数和工具调用并反向映射，首版选择更窄的显示范围。 |
| [ZH Bridge fbb3cc7](https://github.com/velonica0/claude-zh-bridge/blob/fbb3cc7/hooks/register.js)（18） | MIT，Gemini、Google 翻译和独立面板。 | 失败拒绝；将英文也加入上下文，且可跨提供商回退。这里不用隐式换服务。 |
| [Quick Translate c5d251f](https://github.com/AceSilent/quick-translate/blob/c5d251f/hooks/register.tsx)（4）和 [Prompt Translator 6373ac0](https://github.com/CreeperZzz/prompt-translator/blob/6373ac0/hooks/register.tsx)（2） | 前者 MIT，后者根目录未见许可证。都有测试相关文件。 | 前者失败可放行，后者更偏显式命令与改写，不能解决完整闭环。 |

未见许可证不推断有权复用。没有精确下限时不将 Mods 首发版本当作兼容证明。首批七个项目公开 issues 接口快照中 Sermo 有 pi 配置问题，CC Trans 和 Fanyi 有上述 PR，其余当时列表为空。空列表不能证明没有缺陷。

## 静态源码之外的对照

在 Node 运行 `node tests/compare.mjs /path/to/checkouts`。目录下按原仓库名放置表中四份检出，核对入口文件摘要后执行原始 JS 注册函数，注入固定返回的模拟接口，不执行下载的安装程序。仅用于这四个审阅过的版本；Node vm 不构成安全沙箱。原型行使用同样语义的分段校验器，文件名在本地还原。故障指服务失败或缺少有效译文，残留指普通语义中夹中文，漏否定是单一的“不要修改交互逻辑”变为肯定命令。

| 测试对象 | 正常 | 故障 | 残留 | 漏否定 | 保留报告.md |
|---|---|---|---|---|---|
| Fanyi | 发译文 | 发原文 | 发 | 发 | 发 |
| Sermo | 发译文 | 拦截 | 拦截 | 发 | 发 |
| ZH Bridge | 发译文 | 拦截 | 拦截 | 发 | 拦截 |
| LinguaBridge | 发译文 | 拦截 | 拦截 | 发 | 拦截 |
| 本原型 | 发译文 | 拦截 | 拦截 | 拦截 | 发 |

这是针对固定故障的单点实验。“不要删除旧文件”错译为“不要删除新文件”曾经通过。现在能识别这组明确的单向冲突，两个文件在同一句出现时仍可能混淆。不能据此比较真实语言质量。

## 官方边界与后续验证

- [Mods 概览](https://code.claude.com/docs/en/plugins/mods/overview) 与 [参考](https://code.claude.com/docs/en/plugins/mods/reference) 说明终端自 2.1.287 默认支持，存在版本、策略、运行时限和渲染点限制。属于公开扩展面，文档未给出此类组合的长期稳定保证。[公开类型](https://github.com/anthropics/claude-code/blob/main/mods/types/claude-code.d.ts) 可先定位事件，之后要用目标构建和真实回放核验。
- [CLAUDE.md](https://code.claude.com/docs/en/memory) 是持久上下文，[Skills](https://code.claude.com/docs/en/skills) 可按需加载。文件、工具结果、插件、压缩摘要和附件都有独立路径。插件只翻主终端 composer 正文和确认过的回复，绝不说明整个请求全为英文。
- [DeepSeek 模型页](https://api-docs.deepseek.com/quick_start/pricing/) 和 [Chat Completions](https://api-docs.deepseek.com/api/create-chat-completion/) 当前推荐 Flash 名称 deepseek-flash，可选 deepseek-v4-pro。只对官方域名显式禁用 thinking，使用 JSON 输出。后续对合成文本的真实测试见[语音与上下文实验](experiments.md)。
- 下一阶段将中文原始、人工金标准英文、Flash 译文、Pro 译文随机交叉分配给同一模型、同一工具权限、干净工作树的重复任务。先盲评约束违背、漏译、字面量损坏，再看任务测试、设计偏好、时延分位数和实际 usage。比较相同输入下的单块、分句批量和预译。将翻译误差和工作语言效应分别估计。离线回放不能验证这些假设，也没有账号风控方面的证据。
