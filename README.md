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

Yi Jian translates between Chinese and English in the Claude Code terminal. Type or dictate in Chinese and press Enter. Claude receives your message in English. Replies appear in Chinese, with the original English a keystroke away.

<p align="center"><img src="assets/demo.gif" alt="Offline terminal demo" width="100%"></p>

## In the terminal

Send a follow-up while Claude is working and it joins the usual queue. Claude Code handles editing, tool calls and permissions.

**Press Alt+C or F9 to check the English before you send.** The translation appears just above your draft. Press Enter to send it or Tab to edit the English.

Input and reply translation work independently. If you prefer to write in English and read in Chinese, just type in English. For a bilingual view, use `/zh both` to read each paragraph in both languages. Code blocks appear only once.

| Shortcut or command | Action |
| --- | --- |
| Alt+Z / F7 | Toggle input translation. When it’s off, even Chinese goes through unchanged |
| Alt+X / F8 | Show the original reply. Press again to restore your Chinese or bilingual view |
| `/zh en` · `/zh zh` | Read replies in English or switch back to Chinese |
| `/zh retry` | Retry a translation without running the task again |
| `/zh off` | Turn off translation altogether |

## Offline demo

Run the demo from the root of the repository with Node.js 24 or later. No Claude Code installation, subscription or API key is required.

```bash
node tests/demo.mjs
```

The recording above uses a simulated terminal and pre-written translations. To try the controls in an isolated copy of Claude Code, see the [test lab](lab/README.md).

## Install the preview

Yi Jian requires WSL or Linux and Node.js 24 or later. You can give your local coding assistant [these instructions](agent.md) or install it yourself.

Download the [preview](https://github.com/explorerzkb/yijian-claude-translate/releases), unpack it and run the installer from the extracted directory.

```bash
bash bin/setup
```

From your project directory, run `~/.local/share/cc-translate/main/start` to launch Claude Code with Yi Jian. Your usual launch command still works.

On first use, check the translation service address before pasting your DeepSeek API key. The terminal hides the key as you type. Leave the field blank and press Enter to cancel. Your chosen provider receives translation requests directly and bills your account.

Once Claude Code opens, type `/zh` to check the plugin status. **If there’s no response, don’t send your message yet.** With the plugin and its submission hooks active, a failed translation leaves your draft unsent in the input box. If a reply fails to translate, the full original remains available.

## Translation and privacy

Ordinary messages stay in English in the conversation history. Chinese translations of replies appear only in your local view. Files, tool results and answers typed into selection dialogues may still contain Chinese. Use backticks or a fenced code block for text that must stay exactly as written.

Your translation provider receives text from messages you submit or preview and from Claude’s replies. Automatic draft translation is off by default. Replies can include details from your project, so keep sensitive material out of the session.

## Compatibility

Tests of the v0.5.0 preview covered ordinary messages, queued follow-ups, session resumption and Alt shortcuts in an isolated copy of Claude Code 2.1.358 for Linux under WSL2. Results for 2.1.337 come from earlier tests.

The tests used the real client with local stand-ins for the model and translation service. Testing hasn’t yet covered other client builds or a live account with both services online.

### Documentation in Chinese

- [Setup, privacy and rollback](docs/use.md)
- [Terminal layout and keyboard shortcuts](docs/reading.md)
- [Test results and limitations](docs/verification.md)
- [Translation quality and examples of mistakes](docs/quality.md)

## Licence

Yi Jian is an independent project with no affiliation to Anthropic. From the 0.5.0 preview onwards, [MITNC-1.0](LICENSE) allows independent users to run Yi Jian with Claude Code without granting Anthropic or other excluded parties a licence to use it. [v0.4.0-preview](LICENSE-MIT-v0.4.0) retains its original MIT licence.

<p align="center"><strong>Built for Claude Code. Licensed for its users.</strong></p>
