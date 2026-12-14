# Commands and checks

> Languages: **English** · [Português (Brasil)](../pt-BR/cli.md) · [Español](../es/cli.md)

What exists today. The interview (`quipu init`) is not built yet; see the repository's issues.

## Generators

| Command | Creates |
|---|---|
| `quipu new service <name> --type api\|worker\|scheduled-job --lang node\|python [--port 8080]` | a service in `services/<name>` with the task contract, a passing test, a non-root Dockerfile and a compose file that publishes only on `127.0.0.1` (workers and jobs publish nothing) |
| `quipu new app <name>` | a static SPA in `apps/<name>` with `public-env.json` and a `build` that scans `dist/` for secrets |
| `quipu new package <name>` | a shared package in `packages/<name>` |
| `quipu new adr "<title>" [--lang en\|pt-BR\|es]` | the next numbered ADR in the configured folder |
| `quipu new rule <domain> "<title>" [--lang …]` | business rule `BR-nnn` plus a tagged Gherkin scenario in `rules/<domain>/behaviors.feature` |
| `quipu add ci` | the quality-gate workflow, an OIDC deploy template and git hooks, with actions pinned by hash |
| `quipu pin-actions` | pins every `uses: owner/repo@tag` to its commit hash |
| `quipu test-protected` | runs the tests of workspaces marked `"quipu": { "protected": true }` |
| `quipu branch-protection --repo owner/name [--apply]` | prints (or, with `--apply`, runs) the `gh` call that requires the checks and one review |

Generators never overwrite a file.

## Checks

`quipu-check <name>`, or `quipu-check all`. Each finding shows the file and line. Exit code 1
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

A line can opt out of `secrets` with `quipu: allow-secret`, and a port can be public with
`# quipu: public-port ADR-nnnn`. Both stay visible in review, and the port exception needs an
ADR that exists.

## Configuration

`quipu.config.json` at the repository root:

```json
{
  "adrDir": "architecture/decisions",
  "rulesDir": "rules",
  "language": "en",
  "checks": { "actions-pinned": { "level": "warn", "adr": "0007" } }
}
```

A check can only be downgraded to `warn` with an `adr` that exists.

## Python services

Turborepo runs Python services through `quipu-run-python`, so every language follows the same
task contract: `lint` runs ruff, `typecheck` runs mypy, `test` runs `pytest tests/unit`,
`security` runs the secret scan and pip-audit. A missing pip-audit warns locally and fails in CI.
