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

I often dictate changes to Claude Code in Chinese. Halfway through describing how an animation should feel, I’ll think of two more things. Leave the colours alone. And keep the button the same size.

I built Yi Jian so I could get all that down in my own words and still keep the conversation in English. It’s a Claude Code plugin that translates ordinary messages into English as you send them. You read the replies in Chinese, in the same terminal. The Chinese version of each reply is for display only. The English stays in the conversation history.

<p align="center"><img src="assets/demo.gif" alt="Offline terminal demo" width="100%"></p>

## A second look before you send

Most of the time, just press Enter. If Claude’s already working, your follow-up goes into the usual queue. Claude Code still handles editing, tool calls and permissions.

Every so often I want to check a particular phrase. Did ‘leave the colours alone’ come through clearly? That’s when I press **Alt+C** or **F9**, with the draft still in the input box. The English appears just above it. Press Enter to send it, or Tab to edit the English yourself.

If you’d rather write in English for a while, go ahead. English messages pass straight through and you can carry on reading the replies in Chinese.

| To do this | Use |
| --- | --- |
| Send messages exactly as typed, including Chinese | Alt+Z or F7 to switch input translation off or back on |
| Glance at the original reply | Alt+X or F8. Press again to return to your Chinese or bilingual view |
| Read both languages a paragraph at a time, with code shown once | `/zh both` |
| Read replies in English or switch back to Chinese | `/zh en` or `/zh zh` |
| Translate a reply again without repeating the task | `/zh retry` |
| Turn translation off altogether | `/zh off` |

## Try it offline

With Node.js 24 or later installed, run this from the root of the repository. You don’t need Claude Code, a subscription or an API key.

```bash
node tests/demo.mjs
```

The recording above uses a simulated terminal and pre-written translations. The [test lab](lab/README.md) lets you try the controls in an isolated copy of Claude Code.

## Set up Yi Jian for your own projects

You’ll need WSL or Linux and Node.js 24 or later. If you use a local coding assistant, you can give it [the installation instructions](agent.md) and enter the key yourself afterwards.

To install it yourself, download the [preview](https://github.com/explorerzkb/yijian-claude-translate/releases), unpack it and run this in the extracted directory.

```bash
bash bin/setup
```

Back in your project directory, run `~/.local/share/cc-translate/main/start`. Your usual Claude Code command is still available whenever you want to work without Yi Jian.

On first use, check the translation service address before pasting your DeepSeek API key. The terminal won’t echo the key. Leave the field blank and press Enter to cancel. Translation requests go directly to your chosen provider, who bills your account.

Once Claude Code opens, type `/zh`. **If you get no response, hold off sending your message.** Yi Jian can only stop a failed translation from going through if the plugin has loaded and its submission hooks are working. In that case your draft stays in the input box, unsent. If a reply fails to translate, you can still read the original in full.

## What leaves your machine?

Your translation provider receives the text it translates, including messages you preview before sending and passages from Claude’s replies. Automatic translation of unfinished drafts is off. A reply can quote details from your project, so keep sensitive material out of the session.

Only ordinary conversation is translated into English. Files, tool results and answers you type into selection dialogues can still contain Chinese. Put anything that needs to stay exactly as written in backticks or a fenced code block.

## What we’ve tested

We ran the v0.5.0 preview in an isolated copy of Claude Code 2.1.358 for Linux under WSL2. We sent messages, queued follow-ups, resumed sessions and tried the Alt shortcuts. Our results for 2.1.337 come from earlier tests.

We used the real client with local stand-ins for both the model and the translation service. We haven’t tested the whole exchange with a live account and both services online, or verified other client builds.

### Further reading in Chinese

- [Setup, privacy and rollback](docs/use.md)
- [Terminal layout and keyboard shortcuts](docs/reading.md)
- [Test results and limitations](docs/verification.md)
- [Translation quality and examples of mistakes](docs/quality.md)

## Why does a Claude Code plugin say ‘NO CLAUDE’?

**You can use Yi Jian with Claude Code. That doesn’t give Anthropic a licence to use Yi Jian.**

Yi Jian is an independent project with no affiliation to Anthropic. From the 0.5.0 preview onwards, the source is available under [MITNC-1.0](LICENSE), which excludes Anthropic and the other parties named in the licence. [v0.4.0-preview](LICENSE-MIT-v0.4.0) retains its original MIT licence.
