<h1 align="center">译见 · Yi Jian</h1>

<p align="center">Think in Chinese. Work with Claude Code in English.</p>

<p align="center">
  <a href="https://github.com/explorerzkb/yijian-claude-translate/releases"><img alt="Preview release" src="https://img.shields.io/github/v/release/explorerzkb/yijian-claude-translate?include_prereleases&style=flat&label=release&labelColor=282E30&color=426F64"></a>
  <a href="https://github.com/explorerzkb/yijian-claude-translate/actions/workflows/test.yml"><img alt="Offline tests" src="https://img.shields.io/github/actions/workflow/status/explorerzkb/yijian-claude-translate/test.yml?branch=main&style=flat&label=tests&labelColor=282E30&color=426F64"></a>
  <a href="https://nodejs.org/"><img alt="Node 24+" src="https://img.shields.io/badge/Node-24%2B-485453?style=flat&labelColor=282E30"></a>
  <a href="docs/verification.md"><img alt="WSL2 Linux" src="https://img.shields.io/badge/WSL2-Linux-485453?style=flat&labelColor=282E30"></a>
  <a href="LICENSE"><img alt="MIT + NO CLAUDE (MITNC-1.0)" src="https://img.shields.io/badge/license-MIT%20%2B%20NO%20CLAUDE-D97757?style=flat&labelColor=282E30"></a>
</p>

<p align="center"><a href="README.zh-CN.md">简体中文</a> · <a href="使用说明.md">Usage</a> · <a href="docs/verification.md">Verification</a></p>

Type or dictate in Chinese, right where you normally use Claude Code. Yi Jian translates ordinary messages into English before sending them and shows you a Chinese translation of each reply. The English stays in the conversation. You can switch back to it whenever you like.

If you think of something while Claude is working, type your follow-up and press Enter. Claude Code still handles editing, queuing, tool calls and permissions.

<p align="center"><img src="assets/demo.gif" alt="Offline terminal demo" width="100%"></p>

## Try the demo

Node.js 24+ is all you need for the offline demo. No Claude Code, subscription or API key required.

```bash
node tests/demo.mjs
```

The recording uses a simulated terminal session and a fixed set of translations. To try the same idea in an isolated copy of Claude Code, see the [test lab](lab/README.md).

## Install

You’ll need Node.js 24 or later on WSL or Linux. Download the [preview](https://github.com/explorerzkb/yijian-claude-translate/releases), unpack it and run the following command in the extracted folder.

```bash
bash bin/setup
```

From your project directory, run `~/.local/share/cc-translate/main/start`. The first time you do this, check the address of the translation service before you paste your DeepSeek API key. The key won’t appear on screen. Press Enter with the field empty to cancel.

Translation requests go directly to the provider and are billed to your account. Once Claude Code opens, type `/zh` to check that Yi Jian has loaded. You can still start Claude Code the way you did before.

If you’d prefer a local coding assistant to set things up, give it [these instructions](agent.md).

## Use it in a conversation

Press Enter to send your message as usual. If you’d like to read the English first, press **Alt+C** or **F9** before sending. Your original stays in the input box, with the translation just above it. Press Enter to send it or Tab to edit the English.

| Command | What it does |
| --- | --- |
| Alt+Z / F7 | Toggle input translation. Turn it off to send Chinese as written |
| Alt+X / F8 | Switch between the original text and your previous Chinese or bilingual view |
| `/zh both` | Read each paragraph in both languages. Code blocks appear only once |
| `/zh en` · `/zh zh` | Show the original English or switch back to Chinese |
| `/zh retry` | Retry the translation of a reply without running the task again |
| `/zh off` | Turn off translation and send messages as written |

With the plugin loaded and its hooks active, a failed translation of your message leaves the draft in the input box, unsent. If a reply can’t be translated, you can still read the full original.

## Current scope

We tested the v0.5.0 preview on an isolated copy of Claude Code for Linux (2.1.358) under WSL2. The tests covered ordinary messages, queued follow-ups, resuming a session and the Alt shortcuts. Support for 2.1.337 is based on earlier tests.

Both the model and the translation service were simulated. We haven’t tested other builds or run the whole workflow with a live account and both services online.

- [Setup, privacy and rollback](docs/use.md)
- [Interface and keyboard details](docs/reading.md)
- [Test evidence and limitations](docs/verification.md)
- [Translation quality](docs/quality.md)

Yi Jian sends the text it needs to translate to your chosen provider. Automatic translation of unfinished drafts is off by default. Wrap text that needs to stay exactly as written in backticks or a fenced code block. Keep sensitive material out of the session.

Only ordinary messages are translated into English. Files, tool results and text entered elsewhere may still be in other languages.

Yi Jian is an independent project with no affiliation to Anthropic. The source is available under [MITNC-1.0](LICENSE). [v0.4.0-preview](LICENSE-MIT-v0.4.0) retains its original MIT licence.
