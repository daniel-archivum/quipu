# ADR-0007: Quipu's own workflows reference actions by tag until the hashes are resolved

- Status: Accepted (temporary)
- Date: 2026-12-14

## Context

Principle §6.6 requires third-party GitHub Actions to be pinned by full commit hash, and the
`actions-pinned` check enforces it. When Quipu's first workflow was written, the commit hashes
of the actions it uses (`actions/checkout`, `actions/setup-node`, `actions/setup-python`) were
not resolved. A downgraded check needs an ADR (principles §3), so this one records why.

## Decision

- `actions-pinned` runs at level `warn` for Quipu's own repository, in `quipu.config.json`.
- A maintainer runs `npx quipu pin-actions` (which resolves each tag with `git ls-remote`)
  and commits the result.

## Consequences

- Until then, the check reports every unpinned reference as a warning in CI.
- Once the workflows are pinned, a new ADR supersedes this one and the `warn` entry is removed
  from `quipu.config.json`, so the check blocks again.
- Projects generated with `quipu add ci` are not affected: their workflows are pinned when they
  are written.
