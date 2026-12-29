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

> 把刚才那个动画再做轻盈一点，别改变交互逻辑。还有之前的配色不要动。

我常用语音跟 Claude Code 说需求。说到“轻盈一点”，脑子里想的还是刚才那个动画。要是这时候停下来琢磨“轻盈”用英语怎么说，后面那句“配色不要动”说不定就忘了。

所以我给 Claude Code 写了个插件，叫译见。

打字也好，语音输入也好，你只管用中文把话说完。按下回车，译见把英文发给 Claude。等 Claude 回了话，你在原来的位置就能读到中文。译文只供本地阅读，对话历史里留的是英文。

<p align="center"><img src="assets/demo.gif" alt="离线终端演示" width="100%"></p>

## 发完才想起来，还有一句

> 等等，那个按钮可以保留原来的大小。

接着输入，按回车就行。Claude 还在改动画，这句就先排着。编辑消息、调用工具、确认权限，都跟平时一样。

有时候，写完一长段，想确认一句“别改”有没有译反，就在回车前按一下 **Alt+C** 或 **F9**。英文出现在输入框上方，中文原稿还在输入框里。译得对，回车发出去。想亲自改两个词，按 Tab 就能改英文。

| 想做什么 | 怎么做 |
| --- | --- |
| 这次想直接写英文，回复还看中文 | 直接写就行，纯英文默认原样发送 |
| 想把中文也原样发给 Claude | 按 Alt+Z 或 F7 关闭输入翻译，再按一次恢复 |
| 临时看看回复原文 | 按 Alt+X 或 F8，再按一次回到刚才的中文或双语界面 |
| 对照着读 | 输入 `/zh both`，每段都有中英文，代码只显示一次 |
| 只看英文，或换回中文 | 输入 `/zh en` 或 `/zh zh` |
| 回复没翻出来 | 输入 `/zh retry`，只重译回复，任务不会再跑一遍 |
| 暂时不用译见 | 输入 `/zh off`，之后写什么就发什么 |

## 先试试手感

下载项目，进入项目根目录，用 Node.js 24 或更高版本跑一遍离线演示。电脑上没有 Claude Code 也行，不用订阅，不用填密钥。

```bash
node tests/demo.mjs
```

上面的动图录自模拟终端，译文也事先写好了。想亲手试试在 Claude Code 里插话、改稿、切换中英文，可以去[隔离实验室](lab/README.md)看看。

## 装到自己的 Claude Code 里

请在 WSL 或 Linux 下安装，先准备好 Node.js 24 或更高版本。我们测过的 Claude Code 版本是 2.1.337 和 2.1.358。

要是你平时就让编程助手帮忙装软件，把这句话发给它就行。

> 请按 https://github.com/explorerzkb/yijian-claude-translate/blob/main/agent.md 安装译见，只做离线检查。密钥由我自己填。

要自己装，下载[预览版](https://github.com/explorerzkb/yijian-claude-translate/releases)，解压后进入目录，运行下面这条命令。

```bash
bash bin/setup
```

装好后，回到你平时写代码的项目目录，用 `~/.local/share/cc-translate/main/start` 启动。原来的启动命令还在，哪天不想用译见，照旧启动就行。

第一次启动，先看清翻译请求要发到哪儿，再粘贴自己的 DeepSeek 密钥。粘贴时屏幕上看不到密钥，留空按回车就能取消。译见直接向你选的服务商请求翻译，费用记在你自己的账户上。

进了 Claude Code，先输入 `/zh` 看看译见有没有加载。**如果没反应，先别发正文。**

译见和提交钩子都正常工作时，万一翻译失败，原稿会留在输入框里，这条消息不会发给 Claude。回复没译出来，完整的英文原文仍然可以看。

## 哪些话会交给翻译服务？

默认情况下，你打到一半又删掉的话不会发出去。按回车提交、主动核对英文，或是自己打开草稿预译后，翻译服务才会收到相应的文字。回复里也可能提到项目细节，请别用译见处理敏感内容。

译见只把普通对话转成英文。文件、工具返回的结果、在选择框里自己填的答案，都可能保留中文。有些字得一字不差地留下来，比如文件名或按钮文案，最好用反引号括起来。整段代码就放在代码块里。

## 我们试到了哪一步

我们在 WSL2 里单独跑了一份 Linux 版 Claude Code 2.1.358，用译见 0.5.0 预览版试了发消息、排队追问、恢复会话和 Alt 快捷键。2.1.337 的测试结果来自之前的隔离实验。

客户端是真的，模型和翻译服务都由本地程序模拟。真实账号连上两家服务后，从发出中文到读完回复的整个过程，我们还没测过。其他客户端版本也还没验证。

- [配置、隐私和卸载](docs/use.md)
- [界面和快捷键](docs/reading.md)
- [测试过程与结果](docs/verification.md)
- [哪些话容易译错](docs/quality.md)
- [旧版操作指南](docs/original-guide.md)

## 给 Claude Code 写的插件，怎么还写着 NO CLAUDE？

**你可以在 Claude Code 里用译见。Anthropic 不因此获得使用译见的授权。**

译见是独立项目，与 Anthropic 无关联。从 0.5.0 预览版起，译见采用 [MITNC-1.0](LICENSE)，授权范围不包括 Anthropic 等指定主体。0.4.0 预览版仍按[原 MIT 许可证](LICENSE-MIT-v0.4.0)发布。
