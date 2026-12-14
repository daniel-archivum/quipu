# Quipu

> **English** · [Português (Brasil)](README.pt-BR.md) · [Español](README.es.md)

A quipu was the Inca way of keeping the memory of an empire: cords connected by knots, each knot
a record. Quipu does the same for a software project. Every decision, business rule, service and
piece of infrastructure is a knot, connected to the code that implements it.

Quipu is an **architecture-first foundation for new projects**. Instead of starting from an empty
folder, you start from an interview that asks the questions that matter early, records the
answers as decisions, and generates a project that already has:

- **Architecture documentation** that describes the code and is verified against it.
- **Decisions (ADRs) and business rules** recorded separately, each rule backed by scenarios and
  tests.
- **A development pipeline** with gates: issue, surface declaration, rules, security, tests in the
  same commit, documentation in the same PR, human-only merge, deploy only through CI.
- **A security baseline**: no port open to the internet, an edge layer in front of the origin, no
  secret in the frontend, static SPA by default.
- **Services, not a monolith**, in a **Turborepo monorepo** with one task contract for every
  language.
- **Infrastructure as code** in HCL with **OpenTofu**, secure by default.
- **An architecture graph** that grows with the code.
- **Agent-agnostic** tooling: works with Claude Code, Codex, Antigravity or no agent at all.

## Status

**Early.** What exists today: the principles, the decisions behind them, the generators for
services, apps, packages, ADRs and business rules, and the checks that enforce the task contract,
service boundaries and the security baseline, and `quipu adopt`, which applies all of it to a
repository that already has code, with a baseline so that only new problems block. The interview, the infrastructure modules and the
architecture graph are being built; the roadmap lives in the repository's issues.

## Start here

- [Principles](docs/en/principles.md): the rules every generated project starts with, and why.
- [Commands and checks](docs/en/cli.md): the generators and checks that exist today.
- [Decisions](docs/adr/README.md): why Quipu is built the way it is.
- [Contributing](CONTRIBUTING.md)

## License

[Apache-2.0](LICENSE)
