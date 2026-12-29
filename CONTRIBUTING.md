# Contributing

Start with the [project status and evidence map](docs/progress.md), [design decisions](docs/decisions.md) and [changelog](CHANGELOG.md). Check [AGENTS.md](AGENTS.md) for development boundaries. [agent.md](agent.md) covers installation separately.

When reporting a bug, tell us which operating system you use and which versions of Claude Code and Yi Jian you have installed. Explain how to reproduce the problem, what you expected and what happened. Use a made-up example so your messages stay private.

You can run the test suite without Claude Code or API keys:

```bash
node --test tests/*.test.mjs
```

If you’re adding support for a new version of Claude Code, describe any changes to the public API and include your regression test results. Updating the version list alone isn’t enough. See [verification](docs/verification.md).
