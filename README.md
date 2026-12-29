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

A translation layer for the native terminal. Type, dictate, and send follow-ups in Chinese. Ordinary prompts are translated into English before submission; replies are translated for local display. The editor, queue, tools, and permissions remain Claude Code's.

<p align="center"><img src="assets/demo.gif" alt="Offline terminal demo" width="100%"></p>

## Try the demo

Node.js 24+ is enough for the offline demo. No Claude Code, subscription, or API key is needed.

```bash
node tests/demo.mjs
```

The animation shows captured output from the local fixture and simulated host. See the [isolated-client lab](lab/README.md) for the native interface trial.

## Install

Use Node.js 24+ on WSL or Linux. Download and unpack the [preview](https://github.com/explorerzkb/yijian-claude-translate/releases). From the extracted directory run:

```bash
bash bin/setup
```

Run `~/.local/share/cc-translate/main/start` in your working directory. Check the provider address, then enter your own DeepSeek API key at the hidden prompt. An empty line exits. The provider bills your account. Check `/zh` inside the session. Your existing launcher stays unchanged. A local coding assistant can also follow [the setup guide](agent.md).

## Use it in a conversation

Write normally and press Enter. To inspect an English draft, press Alt+C or F9, then Enter to confirm or Tab to edit. Follow-ups use the native queue.

| Command | What it does |
| --- | --- |
| Alt+Z / F7 | Toggle input translation. When off, Chinese is sent verbatim. |
| Alt+X / F8 | Toggle original text and your last translated view |
| /zh both | Read Chinese and English together; keep code once |
| /zh en /zh zh | Show original English or return to Chinese |
| /zh retry | Retry a display translation without rerunning the task |
| /zh off | Disable translation and return to native submission |

If a translation fails, a draft stays unsent, or the original response stays visible. This assumes the plugin has loaded and its hooks are active.

## Current scope

Experimental v0.5.0. Tested on an isolated WSL2 / Linux 2.1.358 client with local simulated services, including the Alt shortcuts. Linux 2.1.337 retains its previous isolation results. Live accounts, real end-to-end model behavior and other builds remain unverified.

- [Setup, privacy, and rollback](docs/use.md)
- [Interface and keyboard details](docs/reading.md)
- [Test evidence and limitations](docs/verification.md)
- [Translation quality](docs/quality.md)

Remote translation sends selected natural-language text to the configured provider. Unsubmitted draft translation is off by default. Preserve complex literals with backticks or fenced code; do not use sensitive material. Files, tool results and other entry points are not necessarily English.

Independent project, not affiliated with Anthropic. [MITNC-1.0](LICENSE) · source available. [v0.4.0-preview](LICENSE-MIT-v0.4.0) retains its MIT terms.
