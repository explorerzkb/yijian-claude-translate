<h1 align="center">译见 · Yi Jian</h1>

<p align="center">用中文思考，让 Claude Code 用英文工作。</p>

<p align="center">
  <a href="https://github.com/explorerzkb/yijian-claude-translate/releases"><img alt="Preview release" src="https://img.shields.io/github/v/release/explorerzkb/yijian-claude-translate?include_prereleases&style=flat-square&label=preview&color=598d80"></a>
  <a href="https://github.com/explorerzkb/yijian-claude-translate/actions/workflows/test.yml"><img alt="Offline tests" src="https://github.com/explorerzkb/yijian-claude-translate/actions/workflows/test.yml/badge.svg"></a>
  <a href="https://nodejs.org/"><img alt="Node 24+" src="https://img.shields.io/badge/Node-24%2B-52665d?style=flat-square"></a>
  <a href="docs/verification.md"><img alt="WSL2 Linux" src="https://img.shields.io/badge/WSL2-Linux-596d80?style=flat-square"></a>
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/license-MITNC--1.0-777d88?style=flat-square"></a>
</p>

<p align="center"><a href="README.md">English</a> · <a href="使用说明.md">使用说明</a> · <a href="docs/verification.md">验证记录</a></p>

在熟悉的终端里直接输入、回车、插话。普通中文消息翻成英文再提交；助手回复在本地显示中文。英文原文随时可看，代码、工具和权限仍由 Claude Code 处理。

<p align="center"><img src="assets/demo.gif" alt="离线终端演示" width="840"></p>

## 试试看

有 Node.js 24+ 的环境即可运行这段离线演示，无需安装 Claude Code、订阅或密钥。

```bash
node tests/demo.mjs
```

演示来自模拟宿主与本地固定译文。希望体验真实客户端的原生界面，请先读[实验室说明](lab/README.md)。

## 日常怎么用

写完按回车就行。想核对刚才的英文，按 F9；确认后回车，或 Tab 修改英文。运行时继续输入追问，按原生规则排队。

| 操作 | 用法 |
| --- | --- |
| /zh both | 中英按段对照，代码只显示一次 |
| /zh en /zh zh | 查看原文或恢复中文 |
| /zh retry | 只重试显示，不重新执行任务 |
| /zh off | 关闭翻译，恢复原生提交 |
| F7 / F8 | 分别切换输入或回复翻译（开发版，模拟验证） |

中文翻译失败时，保留原稿，不发任务；回复翻译失败时显示完整英文。这些行为以插件已正常加载为前提。

## 安装与边界

实验版 0.4.0 在 WSL2 下使用隔离的 Claude Code 2.1.337 临时副本、模拟模型和本地翻译服务验证。真实账号端到端使用与新客户端版本仍待验证，新快捷键仅经过模拟测试。

- [试用、配置与撤回](docs/use.md)
- [界面细节与快捷键](docs/reading.md)
- [测试和性能证据](docs/verification.md)
- [翻译质量与错误案例](docs/quality.md)
- [详细操作指南](docs/original-guide.md)

使用远程翻译服务时，需要翻译的自然语言会发送给配置的服务。草稿预译默认关闭。复杂字面量请使用反引号或围栏；不适合处理敏感内容。普通对话使用英文，文件、工具结果和其他入口仍有独立语境。

译见是独立项目，与 Anthropic 无关联。从 0.5.0 预览版起采用 [MITNC-1.0](LICENSE) 公开源码，排除 Anthropic 等指定主体。已发布的 0.4.0 预览版保留[原 MIT 授权](LICENSE-MIT-v0.4.0)。
