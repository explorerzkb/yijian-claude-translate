# 译见 · yi-jian 0.5.0 实验版

Claude Code 终端的中英文对话翻译插件。当前只允许 Linux 2.1.337 和 2.1.358，已用隔离临时副本和本地模拟服务验证。中文写完按 Alt+C 或 F9 先看英文，确认才回车，Tab 可编辑英文。输入 /zh 查看状态，/zh both 按段对照，/zh words 回看状态词，单独输入 /zh check 可预先指定核对下一条普通中文输入。/zh off 关闭转换。不要用它测试真实密钥或敏感内容。

英文状态词形参考 [beingcognitive/claude-code-spinner](https://github.com/beingcognitive/claude-code-spinner/tree/ca0f82657edf9acfc6780a3f6b8febd16269748a)（Unlicense）和 [Mods 类型](https://github.com/anthropics/claude-code/blob/v2.1.337/mods/types/claude-code.d.ts)。中文短释及用例为本项目编写。状态词是语言趣味，实际操作请核对原生工具与权限提示。

The Mod translates ordinary composer prompts before submission. Assistant translations stay on the local display. Original tool calls and permission decisions are left to the native client. A session-scoped Node worker sends selected prose to the configured translation endpoint. The source checkout is inactive until staged. Never put credentials inside this directory.
