<h1 align="center">译见 · Yi Jian</h1>

<p align="center">Think in Chinese. Work with Claude Code in English.</p>

<p align="center">
  <a href="https://github.com/explorerzkb/yijian-claude-translate/releases"><img alt="Preview release" src="https://img.shields.io/github/v/release/explorerzkb/yijian-claude-translate?include_prereleases&style=flat-square&label=preview&color=598d80"></a>
  <a href="https://github.com/explorerzkb/yijian-claude-translate/actions/workflows/test.yml"><img alt="Offline tests" src="https://github.com/explorerzkb/yijian-claude-translate/actions/workflows/test.yml/badge.svg"></a>
  <a href="https://nodejs.org/"><img alt="Node 24+" src="https://img.shields.io/badge/Node-24%2B-52665d?style=flat-square"></a>
  <a href="docs/verification.md"><img alt="WSL2 Linux" src="https://img.shields.io/badge/WSL2-Linux-596d80?style=flat-square"></a>
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/license-MITNC--1.0-777d88?style=flat-square"></a>
</p>

<p align="center"><a href="README.zh-CN.md">简体中文</a> · <a href="使用说明.md">Usage</a> · <a href="docs/verification.md">Verification</a></p>

A translation layer for the native terminal. Type, dictate, and send follow-ups in Chinese. Ordinary prompts are translated into English before submission; replies are translated for local display. The editor, queue, tools, and permissions remain Claude Code's.

<p align="center"><img src="assets/demo.gif" alt="Offline terminal demo" width="840"></p>

## Try the demo

Node.js 24+ is enough for the offline demo. No Claude Code, subscription, or API key is needed.

```bash
node tests/demo.mjs
```

The animation shows captured output from the local fixture and simulated host. See the [isolated-client lab](lab/README.md) for the native interface trial.

## Use it in a conversation

Write normally and press Enter. To inspect an English draft, press F9, then Enter to confirm or Tab to edit. Follow-ups use the native queue.

| Command | What it does |
| --- | --- |
| /zh both | Read Chinese and English together; keep code once |
| /zh en /zh zh | Show original English or return to Chinese |
| /zh retry | Retry a display translation without rerunning the task |
| /zh off | Disable translation and return to native submission |

If a translation fails, a draft stays unsent, or the original response stays visible. This assumes the plugin has loaded and its hooks are active.

## Current scope

Experimental v0.4.0. WSL2 / Linux Claude Code 2.1.337 was tested in isolation against simulated services. This is not a production-account validation. Newer client versions and recent shortcut changes have not been verified on a real client.

- [Setup, privacy, and rollback](docs/use.md)
- [Interface and keyboard details](docs/reading.md)
- [Test evidence and limitations](docs/verification.md)
- [Translation quality](docs/quality.md)

Remote translation sends selected natural-language text to the configured provider. Unsubmitted draft translation is off by default. Preserve complex literals with backticks or fenced code; do not use sensitive material. Files, tool results and other entry points are not necessarily English.

Independent project, not affiliated with Anthropic. [MITNC-1.0](LICENSE) · source available. [v0.4.0-preview](LICENSE-MIT-v0.4.0) retains its MIT terms.
