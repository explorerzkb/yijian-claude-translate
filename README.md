<h1 align="center">译见 · Yi Jian</h1>

<p align="center">用中文思考，让 Claude Code 用英文工作。</p>

<p align="center">
  <a href="https://github.com/explorerzkb/yijian-claude-translate/releases"><img alt="Preview release" src="https://img.shields.io/github/v/release/explorerzkb/yijian-claude-translate?include_prereleases&style=flat&label=release&labelColor=282E30&color=426F64"></a>
  <a href="https://github.com/explorerzkb/yijian-claude-translate/actions/workflows/test.yml"><img alt="Offline tests" src="https://img.shields.io/github/actions/workflow/status/explorerzkb/yijian-claude-translate/test.yml?branch=main&style=flat&label=tests&labelColor=282E30&color=426F64"></a>
  <a href="https://nodejs.org/"><img alt="Node 24+" src="https://img.shields.io/badge/Node-24%2B-485453?style=flat&labelColor=282E30"></a>
  <a href="docs/verification.md"><img alt="WSL2 Linux" src="https://img.shields.io/badge/WSL2-Linux-485453?style=flat&labelColor=282E30"></a>
  <a href="LICENSE"><img alt="MIT + NO CLAUDE (MITNC-1.0)" src="https://img.shields.io/badge/license-MIT%20%2B%20NO%20CLAUDE-D97757?style=flat&labelColor=282E30"></a>
</p>

<p align="center"><a href="README.en.md">English</a> · <a href="使用说明.md">使用说明</a> · <a href="docs/verification.md">验证记录</a></p>

译见是 Claude Code 的中英文对话插件。照常打字或用语音输入中文，按下回车，Claude 收到的是英文。回复就在原来的位置显示成中文，随时可以切回英文。

<p align="center"><img src="assets/demo.gif" alt="离线终端演示" width="100%"></p>

## 用中文接着聊

Claude 还在写代码，想补一句“配色别动”？直接输入，按回车，消息照常排队。编辑、工具调用和权限确认都沿用 Claude Code 原来的操作。

**想先看看英文，写完再按 Alt+C 或 F9。** 英文会出现在输入框上方，下面的中文原稿还在。按回车发送，按 Tab 可以自己改英文。

输入和回复可以分开设置。比如想用英文提问、看中文回复，直接写英文就行。想中英对照着读，输入 `/zh both`，中英文按段排列，代码只显示一次。

| 快捷键或命令 | 用途 |
| --- | --- |
| Alt+Z / F7 | 开关输入翻译。关掉后，中文也会原样发出 |
| Alt+X / F8 | 查看原文，再按一次回到之前的中文或双语界面 |
| `/zh en` · `/zh zh` | 只看英文或切回中文 |
| `/zh retry` | 重新翻译回复，任务不会重复执行 |
| `/zh off` | 关闭翻译，之后输入什么就发什么 |

## 离线演示

在项目根目录运行下面的命令。只需 Node.js 24 或更高版本，无需安装 Claude Code，也不用订阅或填写密钥。

```bash
node tests/demo.mjs
```

上面的动图录自模拟终端，使用预先写好的译文。想在真实客户端里试试快捷键和排队追问，见[隔离实验室](lab/README.md)。

## 安装预览版

适用于 WSL 或 Linux，需要 Node.js 24 或更高版本。已测试的 Claude Code 版本为 2.1.337 和 2.1.358。

### 让编程助手安装

把这句话发给本机的编程助手即可。

> 请按 https://github.com/explorerzkb/yijian-claude-translate/blob/main/agent.md 安装译见，只做离线检查。密钥由我自己填。

### 手动安装

下载并解压[预览版](https://github.com/explorerzkb/yijian-claude-translate/releases)，进入解压后的目录运行安装脚本。

```bash
bash bin/setup
```

### 首次启动

回到自己的项目目录，运行 `~/.local/share/cc-translate/main/start` 启动带译见的 Claude Code。原来的启动命令仍然可用。

首次启动时，先核对翻译服务地址，再粘贴自己的 DeepSeek 密钥。输入时密钥不会显示在屏幕上，留空按回车即可取消。翻译请求直接发给所选服务商，费用记在你的账户上。

进入 Claude Code 后，输入 `/zh` 查看插件状态。**如果没有响应，请先别发送消息。** 译见和提交钩子正常工作时，输入翻译失败会保留原稿，不会提交给 Claude。回复翻译失败时，仍可查看完整原文。

## 翻译范围与隐私

普通对话以英文保存在 Claude Code 的会话历史里，回复的中文译文只在本地显示。文件、工具结果和选择框中手填的答案仍可能包含中文。需要逐字保留的文件名、按钮文案等请用反引号括起来，整段代码请放进代码块。

草稿预译默认关闭。提交消息、主动核对英文或开启草稿预译时，翻译服务会收到相应的文字。Claude 的回复也会送去翻译，其中可能包含项目细节。请勿用译见处理敏感信息。

## 测试情况

译见 0.5.0 预览版已在 WSL2 的隔离环境中用 Linux 版 Claude Code 2.1.358 测试，覆盖普通消息、排队追问、会话恢复和 Alt 快捷键。2.1.337 的结果来自此前的隔离测试。

测试使用真实客户端，模型和翻译服务均由本地程序模拟。尚未用真实账号同时连接两项服务完成全流程测试，也未验证其他客户端版本。

- [配置、隐私和卸载](docs/use.md)
- [界面和快捷键](docs/reading.md)
- [测试过程与结果](docs/verification.md)
- [哪些话容易译错](docs/quality.md)
- [旧版操作指南](docs/original-guide.md)

## 许可证

译见是独立项目，与 Anthropic 无关联。自 0.5.0 预览版起采用 [MITNC-1.0](LICENSE)。独立用户可以在 Claude Code 中使用译见，Anthropic 等指定主体不因此获得授权。0.4.0 预览版仍适用[原 MIT 许可证](LICENSE-MIT-v0.4.0)。

<p align="center"><strong>为 Claude Code 而生，授权给它的用户。</strong></p>
