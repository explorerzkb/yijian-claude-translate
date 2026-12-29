# 译见 · yi-jian 0.5.0 实验版

译见在 Claude Code 终端里翻译中英文对话。目前仅支持 Linux 版 Claude Code 2.1.337 和 2.1.358。测试使用隔离的临时副本和本地模拟服务。请勿使用真实密钥或敏感内容做测试。

写完中文，按 Alt+C 或 F9 就能先看英文。确认无误再回车，想自己改英文就按 Tab。

- `/zh` 查看当前状态。
- `/zh both` 按段对照中英文。
- `/zh words` 回看最近的英文状态词。
- 单独输入 `/zh check`，下一条普通中文消息会先显示英文，等你确认后再发。
- `/zh off` 关闭翻译。

英文状态词形参考了 [beingcognitive/claude-code-spinner](https://github.com/beingcognitive/claude-code-spinner/tree/ca0f82657edf9acfc6780a3f6b8febd16269748a)（Unlicense）和 [Mods 类型](https://github.com/anthropics/claude-code/blob/v2.1.337/mods/types/claude-code.d.ts)，中文短释和用例由本项目编写。状态词释义只供学词，实际操作请以原生工具和权限提示为准。

Yi Jian translates ordinary messages into English before Claude Code receives them. Chinese translations of replies appear only on your screen. Claude Code handles tool calls and permission prompts. Each session has its own Node.js worker, which sends selected text to your chosen translation service.

The plugin stays inactive until you stage it. Never store credentials in this directory.
