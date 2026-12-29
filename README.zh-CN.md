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

照常在 Claude Code 里打字，或者用语音输入中文。译见会把普通消息翻成英文再提交，把回复译成中文，显示在原来的位置。对话里保留的是英文，随时可以切回去看。

Claude 还在忙，忽然想补一句？接着输入，按回车就行。编辑、排队、工具调用和权限确认都由 Claude Code 处理。

<p align="center"><img src="assets/demo.gif" alt="离线终端演示" width="100%"></p>

## 试试看

有 Node.js 24 或更高版本就能看离线演示。无需安装 Claude Code，也不需要订阅或密钥。

```bash
node tests/demo.mjs
```

这段演示录自模拟终端，译文是预先写好的。想亲手试试真实客户端里的操作，可以看看[隔离实验室说明](lab/README.md)。

## 安装

请在 WSL 或 Linux 下使用 Node.js 24 或更高版本。目前验证过的 Claude Code 版本是 2.1.337 和 2.1.358。

如果你用的编程助手能操作这台电脑，把下面这句话发给它就行。

> 请按 https://github.com/explorerzkb/yijian-claude-translate/blob/main/agent.md 安装译见，只做离线检查。密钥由我自己填。

想自己装的话，下载并解压[预览版](https://github.com/explorerzkb/yijian-claude-translate/releases)，在解压后的目录里运行下面这条命令。

```bash
bash bin/setup
```

回到你的项目目录，运行 `~/.local/share/cc-translate/main/start`。第一次启动时，先核对屏幕上的翻译服务地址，再粘贴自己的 DeepSeek 密钥。输入时屏幕上不会显示密钥。留空按回车就能退出。

译见会把翻译请求直接发给服务商，费用从你自己的账户扣。进入 Claude Code 后，输入 `/zh` 确认译见已加载。原来的启动命令照常可用。

## 日常怎么用

平时写完按回车就行。临发前想看一眼英文，按 **Alt+C** 或 **F9**。中文原稿还在输入框里，英文就显示在上方。意思对了，按回车发送。想自己改英文，按 Tab。

| 操作 | 用法 |
| --- | --- |
| `/zh both` | 中英按段对照，代码只显示一次 |
| `/zh en` · `/zh zh` | 看英文原文，或切回中文 |
| `/zh retry` | 只重新翻译回复，不重复执行任务 |
| `/zh off` | 关闭翻译，输入什么就发什么 |
| Alt+Z / F7 | 切换输入翻译，关掉后中文也原样提交 |
| Alt+X / F8 | 在原文和上次的中文或双语视图之间切换 |

译见正常加载、相关钩子生效时，如果输入翻译失败，原稿会留在输入框里，不会发出去。如果回复翻译失败，你仍然能看到完整的英文原文。

## 验证范围与使用限制

我们在 WSL2 里用隔离的 Claude Code 2.1.358（Linux）测试了译见 0.5.0 预览版，验证了普通输入、排队追问、恢复会话和 Alt 快捷键。对 2.1.337 的支持沿用此前的隔离测试结果。

两项服务都由本地程序模拟。我们还没用真实订阅把 Claude 和翻译服务连起来跑完整个流程，也没验证其他客户端版本。

- [试用、配置与撤回](docs/use.md)
- [界面细节与快捷键](docs/reading.md)
- [测试和性能证据](docs/verification.md)
- [翻译质量与错误案例](docs/quality.md)
- [旧版操作指南](docs/original-guide.md)

使用远程翻译时，服务商会收到需要翻译的文字。草稿预译默认关闭。需要原样保留的复杂文本，请用反引号或代码块包起来。别用译见处理敏感内容。

英文对话只针对普通消息。文件、工具结果和从其他入口输入的内容仍可能包含中文。

译见是独立项目，与 Anthropic 无关联。从 0.5.0 预览版起，源码按 [MITNC-1.0](LICENSE) 许可提供，Anthropic 等指定主体不在授权范围内。0.4.0 预览版保留[原 MIT 授权](LICENSE-MIT-v0.4.0)。
