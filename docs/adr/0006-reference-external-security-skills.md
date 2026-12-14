# ADR-0006: Reference external security skills instead of copying them

- Status: Accepted
- Date: 2026-12-14

## Context

Good security skills for coding agents already exist, such as `trailofbits/skills` and
`AgentSecOps/SecOpsAgentKit`. Both are licensed CC-BY-SA-4.0 (SecOpsAgentKit's code is also
offered under MPL-2.0). CC-BY-SA is share-alike and is not designed for software, so copying
that content into Quipu would conflict with Quipu's Apache-2.0 license.

## Decision

- Quipu **references** external skills as dependencies and states at which pipeline stage each
  one runs. It does not vendor their content.
- The underlying open-source tools (secret scanners, IaC and container scanners, SAST) are used
  directly in CI.

## Consequences

- Users install the external skills separately, and their availability is outside Quipu's
  control. The pipeline must keep working, with CI gates, when they are not installed.
- The license of each referenced skill must be checked again before it is recommended.
