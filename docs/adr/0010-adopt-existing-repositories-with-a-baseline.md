# ADR-0010: Existing repositories adopt Quipu in steps, with a baseline that only shrinks

- Status: Accepted
- Date: 2026-12-14

## Context

Most teams that want Quipu already have code. Run against a real repository, the checks fail on
problems that already exist (open ports, missing tasks, undocumented services) and the adoption
stops on day one. Moving the code into Quipu's layout first is a migration nobody schedules.

graphify ([safishamsi/graphify](https://github.com/safishamsi/graphify)) applies to existing
repositories with a pattern worth reusing: one install command, a deterministic first pass over
the code with no model, a report with suggested questions, a confidence mark on every fact
(`EXTRACTED` or `INFERRED`), an ignore file, incremental updates and an uninstall.

## Options considered

| Option | For | Against |
|---|---|---|
| Require the repository to match Quipu's layout | one code path | nobody adopts |
| Every check warns until the team turns it on | easy start | new problems keep arriving while nothing blocks |
| **Baseline of today's problems, levels decided in ADRs** | new problems block from day one; old ones are paid down | one more file to keep |

## Decision

- `quipu adopt` reads the repository deterministically (no model, no network) and **changes no
  existing code**. It writes only new files, plus a marked block in `AGENTS.md` and `CLAUDE.md`,
  and lists everything in `.quipu/manifest.json` so that `quipu adopt --undo` removes exactly that.
- Every fact found carries its evidence and a confidence: **detected** (a file states it) becomes
  configuration; **inferred** becomes a question in `.quipu/answers.json`, answered by a person
  (or through an agent, skill `quipu-adopt`) and applied with `quipu adopt --update`. The service
  type is always asked.
- Units of code are declared in `quipu.config.json` (`workspaces`: path, kind, type, task
  commands), so a repository that is not an npm monorepo follows the task contract without moving.
  `quipu run <task>` runs them; moving to Turborepo is a later decision.
- The problems of the day go to `.quipu/baseline.json`. A baselined finding warns; a new one
  blocks. Entries are keyed by check, file and message, without the line, so editing a file does
  not turn an old problem into a new one. **The baseline only shrinks**: `quipu baseline prune`
  removes what was fixed, and `quipu-check baseline --base` blocks an entry added without an ADR.
  A unit configured later by an answer brings its existing problems under the adoption ADR.
- Adoption has levels, each recorded in an ADR in the project: 0 observes, 1 blocks new problems
  except in documentation, 2 blocks every new problem, 3 requires an empty baseline. A level
  without an existing ADR is an error.
- The checks and CLI are copied into `.quipu/tooling/` (without tests), so the gate runs with Node
  alone and the version is reviewed like any other change, until Quipu is published as a package.
- graphify's output (`graphify-out/graph.json`) is only listed in the report for now; using its
  communities to propose architecture sections is follow-up work.

## Consequences

- The adoption gate blocks new problems from the first pull request, without a migration.
- The vendored tooling adds about 650 KB to the repository and is refreshed by running
  `quipu adopt --update` from a newer Quipu checkout.
- A baseline with secrets in it is a list of credentials to rotate; the report puts them first.
- Detection is heuristic outside what files state; that is why inferred facts are questions.
