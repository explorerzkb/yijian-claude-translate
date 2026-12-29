<h1 align="center">译见 · Yi Jian</h1>

<p align="center">用中文思考，让 Claude Code 用英文工作。</p>

<p align="center">
  <a href="https://github.com/explorerzkb/yijian-claude-translate/releases"><img alt="Preview release" src="https://img.shields.io/github/v/release/explorerzkb/yijian-claude-translate?include_prereleases&style=flat&label=release&labelColor=282E30&color=426F64"></a>
  <a href="https://github.com/explorerzkb/yijian-claude-translate/actions/workflows/test.yml"><img alt="Offline tests" src="https://img.shields.io/github/actions/workflow/status/explorerzkb/yijian-claude-translate/test.yml?branch=main&style=flat&label=tests&labelColor=282E30&color=426F64"></a>
  <a href="https://nodejs.org/"><img alt="Node 24+" src="https://img.shields.io/badge/Node-24%2B-485453?style=flat&labelColor=282E30"></a>
  <a href="docs/verification.md"><img alt="WSL2 Linux" src="https://img.shields.io/badge/WSL2-Linux-485453?style=flat&labelColor=282E30"></a>
  <a href="LICENSE"><img alt="MIT + NO CLAUDE (MITNC-1.0)" src="https://img.shields.io/badge/license-MIT%20%2B%20NO%20CLAUDE-D97757?style=flat&labelColor=282E30"></a>
</p>

<p align="center"><a href="README.md">English</a> · <a href="使用说明.md">使用说明</a> · <a href="docs/verification.md">验证记录</a></p>

在熟悉的终端里直接输入、回车、插话。普通中文消息翻成英文再提交；助手回复在本地显示中文。英文原文随时可看，代码、工具和权限仍由 Claude Code 处理。

<p align="center"><img src="assets/demo.gif" alt="离线终端演示" width="100%"></p>

## 试试看

有 Node.js 24+ 的环境即可运行这段离线演示，无需安装 Claude Code、订阅或密钥。

```bash
node tests/demo.mjs
```

演示来自模拟宿主与本地固定译文。希望体验真实客户端的原生界面，请先读[实验室说明](lab/README.md)。

## 安装

在 WSL 或 Linux 中使用 Node.js 24+。已验证的客户端版本为 2.1.337 和 2.1.358。可将下面这句话发给有本地操作能力的编程助手。

> 请按 https://github.com/explorerzkb/yijian-claude-translate/blob/main/agent.md 安装译见，只做离线检查。密钥由我自己填。

也可以自己安装。下载并解压[预览版](https://github.com/explorerzkb/yijian-claude-translate/releases)，进入项目目录运行以下命令。

```bash
bash bin/setup
```

在要工作的目录运行 `~/.local/share/cc-translate/main/start`。首次启动会显示翻译服务地址，在隐藏输入框粘贴自己的 DeepSeek 密钥，空回车退出。译文请求直达服务商，使用自己的额度。进入会话先用 `/zh` 确认已加载。原启动命令不变。

## 日常怎么用

写完按回车就行。想核对刚才的英文，按 Alt+C 或 F9。确认后回车，或 Tab 修改英文。运行时继续输入追问，按原生规则排队。

| 操作 | 用法 |
| --- | --- |
| /zh both | 中英按段对照，代码只显示一次 |
| /zh en /zh zh | 查看原文或恢复中文 |
| /zh retry | 只重试显示，不重新执行任务 |
| /zh off | 关闭翻译，恢复原生提交 |
| Alt+Z / F7 | 切换输入翻译，关闭后中文也原样提交 |
| Alt+X / F8 | 在原文与上次的中文或双语视图之间切换 |

中文翻译失败时，保留原稿，不发任务；回复翻译失败时显示完整英文。这些行为以插件已正常加载为前提。

## 安装与边界

0.5.0 预览版在 WSL2 的 Linux 2.1.358 临时副本中通过了普通输入、排队、恢复和 Alt 快捷键回放。2.1.337 沿用此前的隔离验证。模型和翻译均为模拟服务，真实订阅、联网端到端体验与其他版本未验证。

- [试用、配置与撤回](docs/use.md)
- [界面细节与快捷键](docs/reading.md)
- [测试和性能证据](docs/verification.md)
- [翻译质量与错误案例](docs/quality.md)
- [详细操作指南](docs/original-guide.md)

使用远程翻译服务时，需要翻译的自然语言会发送给配置的服务。草稿预译默认关闭。复杂字面量请使用反引号或围栏；不适合处理敏感内容。普通对话使用英文，文件、工具结果和其他入口仍有独立语境。

译见是独立项目，与 Anthropic 无关联。从 0.5.0 预览版起采用 [MITNC-1.0](LICENSE) 公开源码，排除 Anthropic 等指定主体。已发布的 0.4.0 预览版保留[原 MIT 授权](LICENSE-MIT-v0.4.0)。
