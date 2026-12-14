# Commands and checks

> Languages: **English** · [Português (Brasil)](../pt-BR/cli.md) · [Español](../es/cli.md)

What exists today. The interview (`quipu init`) is not built yet; see the repository's issues.

## Generators

| Command | Creates |
|---|---|
| `quipu new service <name> --type api\|worker\|scheduled-job --lang node\|python [--port 8080]` | a service in `services/<name>` with the task contract, a passing test, a non-root Dockerfile and a compose file that publishes only on `127.0.0.1` (workers and jobs publish nothing), and its architecture document already in the map |
| `quipu new app <name>` | a static SPA in `apps/<name>` with `public-env.json` and a `build` that scans `dist/` for secrets |
| `quipu new package <name>` | a shared package in `packages/<name>` |
| `quipu new adr "<title>" [--lang en\|pt-BR\|es]` | the next numbered ADR in the configured folder |
| `quipu new rule <domain> "<title>" [--lang …]` | business rule `BR-nnn` plus a tagged Gherkin scenario in `rules/<domain>/behaviors.feature` |
| `quipu new feature <area.name> "<title>" [--audience user\|internal] [--sources "a/**,b/**"]` | registers the feature in `product/features.json`; for user features, a manual section in every manual language, mapped to its code |
| `quipu add docs [--lang en\|pt-BR\|es]` | the `architecture/` and `manual/` folders with their guides, the two docs maps and `product/features.json` |
| `quipu add ci` | the quality-gate workflow (with the Docs gate), a PR template, the `docs-update` skill, an OIDC deploy template and git hooks, with actions pinned by hash |
| `quipu pin-actions` | pins every `uses: owner/repo@tag` to its commit hash |
| `quipu test-protected` | runs the tests of workspaces marked `"quipu": { "protected": true }` |
| `quipu branch-protection --repo owner/name [--apply]` | prints (or, with `--apply`, runs) the `gh` call that requires the checks and one review |
| `quipu run <task> [--base <ref>]` | runs a task of the contract (`lint`, `test`…) in every workspace, npm or declared in `quipu.config.json`; with `--base`, only in workspaces changed since that ref |

Generators never overwrite a file.

## Checks

`quipu-check <name>`, or `quipu-check all` (everything except `dist-secrets`, `manual-coverage` and `docs-drift`, which need a build or a base branch). Each finding shows the file and line. Exit code 1
when there is any error.

| Check | Fails when |
|---|---|
| `task-contract` | a workspace lacks `quipu.kind`, a required task, or any test file |
| `boundaries` | a service depends on or imports another service, or workspaces form a cycle |
| `compose-ports` | a compose file publishes a port without `127.0.0.1` |
| `public-env` | an app exposes a public variable not listed in `public-env.json`, or lists a secret-looking one |
| `secrets` | a file git would commit contains a credential |
| `dist-secrets` | an app's build output contains a credential |
| `actions-pinned` | a third-party action is not pinned to a commit hash |
| `docs-map` | a mapped document or glob points to nothing, or a service or app is not described by any architecture document |
| `doc-refs` | a code reference in the architecture (`path`, `path:line`, `path::symbol`) does not resolve |
| `manual-style` | a manual section lacks its shape (what it is, scenarios with preconditions, steps and expected result, troubleshooting) or contains code or technical jargon |
| `manual-coverage` | a new user feature has no manual section (one that already lacked it only warns; pass `--base`) |
| `docs-drift` | the change touched code a document describes, and the document was neither updated nor justified (`--base`, `--event`, `--markdown <dir>` for the PR comment) |
| `baseline` | adopted repositories: the baseline is invalid, cites a missing ADR, grew without an ADR (`--base`), or is not empty at level 3 |

A line can opt out of `secrets` with `quipu: allow-secret`, and a port can be public with
`# quipu: public-port ADR-nnnn`. Both stay visible in review, and the port exception needs an
ADR that exists.

## Keeping documentation current

On every pull request the **Docs** job runs `docs-drift` and posts the result as a sticky
comment. For each listed document, update it in the PR, or add a line to the PR description:

```
docs-unchanged: architecture/services/billing.md — only an internal log message changed
```

Editing the description re-runs the job. The `docs-update` skill walks an agent through the same
steps.

## Adopting Quipu in an existing repository

For a repository that already has code ([ADR-0010](../adr/0010-adopt-existing-repositories-with-a-baseline.md)).
From the repository root, with a Quipu checkout:

```bash
node /path/to/quipu/tooling/cli/bin/quipu.mjs adopt --dry-run      # what it would create
node /path/to/quipu/tooling/cli/bin/quipu.mjs adopt --lang en --level 1
```

| Command | Does |
|---|---|
| `quipu adopt [--level 0\|1\|2] [--lang en\|pt-BR\|es] [--docs-dir <dir>] [--yes] [--dry-run]` | detects languages, units of code, infrastructure, CI, ADRs and agent files; configures what the files state; writes the docs folders, one `planned` architecture document per unit, the adoption ADR, the baseline, `.quipu/adoption-report.md` and `.quipu/answers.json`; copies the tooling to `.quipu/tooling/`; adds the `quipu.yml` workflow to GitHub repositories |
| `quipu adopt --update [--yes]` | applies the answers, configures units that appeared since, prunes the baseline and refreshes the tooling copy |
| `quipu adopt --undo [--force]` | removes what the adoption added; files the team edited since stay unless `--force` |
| `quipu baseline prune` | removes fixed problems from the baseline |

- **Nothing existing is rewritten.** Only new files, plus a block between `<!-- quipu:start -->`
  and `<!-- quipu:end -->` in `AGENTS.md` and `CLAUDE.md`. If `architecture/` or `manual/` exists,
  pass `--docs-dir` (for example `docs/quipu`). Existing ADRs numbered `NNNN-` are kept, with
  their numbering, and the adoption ADR takes the next number.
- **Detected or inferred.** A Dockerfile or a Vite config states what a folder is; a folder under
  `libs/` only suggests it. Inferred facts become questions; `--yes` accepts every suggestion.
  The service type is always asked. `.quipuignore` (gitignore-like) hides paths from detection.
- **Levels:** 0 observes; 1 blocks new problems except in documentation; 2 blocks every new
  problem; 3 requires an empty baseline. Raising the level is a new ADR.
- **Baseline:** today's problems warn, new ones block. It only shrinks; an entry added later
  needs `"adr"` with an existing ADR. A unit configured later by an answer brings its existing
  problems under the adoption ADR.
- The checks then run from the copy: `node .quipu/tooling/checks/bin/quipu-check.mjs all`.

## Configuration

`quipu.config.json` at the repository root:

```json
{
  "adrDir": "architecture/decisions",
  "rulesDir": "rules",
  "language": "en",
  "checks": { "actions-pinned": { "level": "warn", "adr": "0007" } },
  "workspaces": [{ "path": "api", "kind": "service", "type": "api", "tasks": { "lint": "ruff check .", "test": "pytest" } }],
  "adoption": { "level": 1, "adr": "0002", "baseline": ".quipu/baseline.json" },
  "docs": {
    "architectureDir": "architecture",
    "maps": { "architecture": "architecture/_meta/map.yaml", "manual": "manual/_meta/map.yaml" },
    "manualDir": "manual",
    "manualLanguages": ["en", "pt-BR", "es"],
    "manualAllowedTerms": [],
    "featuresFile": "product/features.json"
  }
}
```

A check can only be downgraded to `warn` with an `adr` that exists.

`workspaces` declares units of code without moving them (used by adopted repositories; an entry
with the path of an npm workspace adds or overrides its kind, type and tasks). `adoption` exists
only in adopted repositories, and its level needs an ADR that exists, like a downgraded check.

## Python services

Turborepo runs Python services through `quipu-run-python`, so every language follows the same
task contract: `lint` runs ruff, `typecheck` runs mypy, `test` runs `pytest tests/unit`,
`security` runs the secret scan and pip-audit. A missing pip-audit warns locally and fails in CI.
