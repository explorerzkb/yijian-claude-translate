# Contributing

Start with the [project status and evidence map](docs/progress.md), [design decisions](docs/decisions.md), and [changelog](CHANGELOG.md). See [AGENTS.md](AGENTS.md) for development boundaries. The separate [agent.md](agent.md) guides installation.

Please include your operating system, Claude Code version, plugin version, reproduction steps, and expected versus observed behavior. Use synthetic examples rather than private messages.

The test suite can run without Claude Code or API keys:

```bash
node --test tests/*.test.mjs
```

To propose a new client version, provide the public API changes and verified regression evidence; don't just enlarge the supported-version list. See [verification](docs/verification.md).
