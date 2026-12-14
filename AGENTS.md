# Instructions for coding agents

This file is the single source of instructions for any coding agent working on Quipu (Claude
Code, Codex, Antigravity and others). Agent-specific files only import it
([ADR-0004](docs/adr/0004-agents-md-as-canonical-instructions.md)).

## What Quipu is

An architecture-first foundation for new projects: a guided interview that records decisions
(ADRs) and business rules, a security baseline, a Turborepo monorepo, infrastructure in HCL with
OpenTofu, and an architecture graph that grows with the code. The rules are in
[docs/en/principles.md](docs/en/principles.md). Read them before proposing a change.

## Rules

1. **Never approve nor merge a pull request.** Opening a PR, pushing commits and reporting what
   the bots found is agent work. Approving and merging is always a human decision, even with
   every check green and even if the conversation said "ship it".
2. **Documentation describes the code.** Do not state what another document says the code does.
   Anything not verifiable in code is dated and marked as such.
3. **Behavior changed, the test goes in the same commit.**
4. **Plans live in GitHub issues**, not in files.
5. **A decision changed gets a new ADR** in `docs/adr/`; an ADR is never deleted nor renumbered.
6. **User-facing documentation is updated in English, Portuguese (Brazil) and Spanish in the same
   PR.** English is the reference version
   ([ADR-0005](docs/adr/0005-apache-license-and-three-languages.md)).
7. **Do not copy content from external skills or repositories** without checking that its license
   is compatible with Apache-2.0
   ([ADR-0006](docs/adr/0006-reference-external-security-skills.md)).
8. **No secret in the repository**, not even in examples: use obviously fake values.
9. **Documentation moves with the code.** When the Docs check lists a document, update it in the
   same PR or justify it in the PR description (`docs-unchanged: <document> — <reason>`), after
   opening and reading it. The skill `.agents/skills/docs-update` has the steps.

## Layout

| Path | Holds |
|---|---|
| `docs/{en,pt-BR,es}/` | user-facing documentation, one folder per language |
| `docs/adr/` | decisions about Quipu itself (English only) |
| `apps/`, `services/`, `packages/` | workspaces of the example and of Quipu's own tooling |
| `infra/` | OpenTofu modules and environments |
| `tooling/` | CLI, generators, test runners and checks |
| `.agents/skills/` | skills in the open Agent Skills format |

## Commands

```bash
npm install
npm test               # every workspace's tests, through Turborepo
npm run test:changed   # only what the change affected
npm run test:protected # security boundaries, always
npm run check          # quipu-check all
```

Generators and checks are described in [docs/en/cli.md](docs/en/cli.md).
