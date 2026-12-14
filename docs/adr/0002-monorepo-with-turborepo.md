# ADR-0002: Monorepo with Turborepo and one task contract

- Status: Accepted
- Date: 2026-12-14

## Context

Generated projects are made of several services, a frontend, shared packages and
infrastructure. Retrofitting a monorepo on a repository that grew without one is expensive:
undeclared workspaces make task orchestration a silent no-op, and special cases pile up for
whatever lives at the root. Tests also tend to be run differently in each part of the system.

## Decision

- A monorepo from the first commit, with `apps/`, `services/`, `packages/`, `infra/` and
  `tooling/`.
- **Turborepo** orchestrates every task. Every workspace, in any language, implements the same
  task contract: `lint`, `typecheck`, `test`, `test:integration`, `security`, `build`.
- CI runs `--affected` with `TURBO_SCM_BASE` set to the base branch; protected tests always run.

## Consequences

- Non-JavaScript projects need Node.js as build tooling. This is accepted in exchange for one
  orchestrator and one way to run tests everywhere.
- Turborepo's package graph becomes a deterministic source of edges for the architecture graph.
- A `task-contract` check is needed to fail workspaces without tests.
