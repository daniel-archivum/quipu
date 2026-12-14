# ADR-0004: `AGENTS.md` as the canonical agent instructions

- Status: Accepted
- Date: 2026-12-14

## Context

Quipu must work equally well with Claude Code, Codex, Antigravity and other coding agents.
Each agent reads instructions and skills from different places, and copies of the same
instructions in several files diverge over time.

## Decision

- `AGENTS.md` is the single source of agent instructions. Agent-specific files, such as
  `CLAUDE.md`, only import it.
- Skills use the open Agent Skills format (`SKILL.md`) in `.agents/skills/`, synced to each
  agent's folder by a script.
- The interview and generators are a CLI. Gates live in git hooks and CI; no rule depends on an
  agent-specific hook.

## Consequences

- A sync script and a conformance check per supported agent are needed, because the folder each
  agent reads from changes over time.
- Anything an agent can do through a skill, a person can do through the CLI.
