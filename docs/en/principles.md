# Quipu principles

> Languages: **English** · [Português (Brasil)](../pt-BR/principios.md) · [Español](../es/principios.md)
>
> English is the reference version. When translations disagree, English wins, and the
> disagreement is a bug.

These are the rules every project born from Quipu starts with. Each rule carries **why** it
exists, because a rule without a reason gets skipped the first time it is inconvenient.
A rule is only real when a **check** verifies it; the "Verified by" lines say which one.
Checks that do not exist yet are marked *(planned)*.

## 1. Documentation describes the code

1. Every statement in `architecture/` describes what is in the code, verified at the source.
   Never what another document says the code does.
   *Why:* documentation copied from documentation drifts silently, and wrong documentation is
   worse than none: the reader trusts it.
2. A statement that cannot be verified in code (a manual step on a server, a number measured
   once) is **dated** and **marked** as such.
3. **Intent** and **state** are different things. A decision taken in the interview, before
   any code exists, is `planned`. It becomes `verified` when it points to code that resolves.
   *Verified by:* the architecture graph *(planned)*.
4. Plans and investigations live in **issues**, not in files. Files hold what exists.

## 2. Decisions and business rules are recorded separately

| | ADR | Business rule (BR) |
|---|---|---|
| Answers | why the technical solution is this one | what the business requires |
| Decided by | engineering | the business (client, product) |
| Lifecycle | immutable; a changed decision gets a new ADR that supersedes the old one | current; versioned, changes when the business changes |
| Shape | context, decision, consequences | `BR-012`: statement, reason, owner, exceptions + Gherkin scenarios |

Every BR has at least one scenario, and every scenario has a test.
*Verified by:* `br-coverage` *(planned)*.

## 3. Development follows a pipeline, not improvisation

| # | Stage | Gate |
|---|---|---|
| 1 | **Issue** with the plan | issue linked to the PR |
| 2 | **Surface destination**: every new route, table, function, bucket or service is declared before code | surface declared |
| 3 | **Rule and contract**: BR and scenario; API/queue contract | `br-coverage`, contract validation |
| 4 | **Data and security**: CRUD matrix per role (with the reason of each cell) before any table | matrix approved, then measured |
| 5 | **Test with the code**: behavior changed, the test goes in the same commit | Turborepo task contract |
| 6 | **Documentation in the same PR** | drift by impact |
| 7 | **Pull request**: bots evaluated, every ignored warning justified in a comment | required checks green |
| 8 | **Merge: humans only.** An agent never approves nor merges a PR | required review |
| 9 | **Deploy only through CI**: staging automatic, production with approval | protected environment |

Gates **block by default**. Downgrading a gate to advisory requires an ADR.
*Why:* a gate that only reports is ignored under deadline pressure.

## 4. Monorepo with one task contract

1. One repository from the first commit: `apps/`, `services/`, `packages/`, `infra/`,
   `tooling/`. Retrofitting a monorepo later costs far more than starting with one.
2. **Every workspace implements the same tasks**, whatever its language:
   `lint`, `typecheck` (if typed), `test`, `test:integration` (if it has external
   dependencies), `security`, `build` (if it produces an artifact).
   Non-JavaScript workspaces get a minimal `package.json` that delegates to a runner in
   `tooling/`.
3. CI runs only what the PR affected (`turbo run … --affected`), with `TURBO_SCM_BASE` set to
   the base branch. *Why:* without it, CI does not find the base branch in the checkout and
   silently runs everything.
4. **Protected tests** (security boundaries, authorization, frozen contracts) always run,
   outside `--affected`.
5. A workspace without a `test` task, or with zero tests, fails the PR.
   *Verified by:* `quipu-check task-contract`.

## 5. Services, not a monolith

Separable by construction, granular by criterion.

1. Each service is its own workspace and **deploys independently**.
2. A service **never imports another service's code**; shared code lives in `packages/`.
3. Each service **owns its data**. Another service reads it through the API or a queue, never
   from the table.
4. Services talk only through **versioned contracts** (OpenAPI for HTTP, AsyncAPI for queues)
   in `packages/contracts`.
5. No dependency cycles between services.
   *Verified by (2, 5):* `quipu-check boundaries`, for JavaScript and TypeScript imports and
   workspace dependencies.
6. Every service is born with: health check, memory and CPU limits, timeouts shorter than its
   callers', idempotent consumers with retry and dead-letter queue, distributed tracing.
7. **When to split:** different scaling, failure that must not take the rest down, security or
   sensitive-data boundary, different language, different team, long or asynchronous work.
   One service per CRUD entity is an anti-pattern. Each split is an ADR with its criterion.

## 6. Security baseline (always on)

1. **No port open directly to the internet.** Deny by default. Only the edge proxy receives
   outside traffic; databases, queues, caches and admin panels are never public.
   - On a VPS, services publish ports on `127.0.0.1` only. *Why:* Docker writes its own
     iptables rules and **bypasses ufw/firewalld**; a port published on `0.0.0.0` is exposed
     even with the firewall "closed".
   - SSH by key only, no root login, ideally not public at all (VPN or authenticated tunnel).
   *Verified by:* `quipu-check compose-ports`; an exception needs `# quipu: public-port ADR-nnnn`
   on the line, citing an ADR that exists.
2. **An edge layer between users and infrastructure** whenever possible (Cloudflare,
   CloudFront + WAF, Azure Front Door, Cloud Armor…): TLS, WAF, DDoS protection, rate
   limiting, hidden origin. The origin accepts traffic **only from the edge**; a tunnel with
   no inbound port is the simplest way.
3. **No secret in the frontend.** Everything shipped to the browser is public. Only keys
   designed to be public go there. Three layers: secret scanning before commit and in CI; an
   allowlist of variables exposed to the frontend; a scan of the built artifact (`dist/`).
   *Why:* `.gitignore` patterns miss real file names; a scanner does not.
   *Verified by:* `quipu-check secrets` and gitleaks in CI; `quipu-check public-env`;
   `quipu-check dist-secrets` in every app's `build`.
4. **Prefer a static SPA** when the product allows: static files on a CDN, no application
   server exposed, no server code where a secret could leak. The frontend never talks directly
   to an internal service. When SEO or first paint requires SSR, an extra gate checks the
   server/client boundary.
5. Tenant and identity come from the **session**, never from the request payload.
6. CI deploys through **OIDC**, without long-lived keys; third-party actions pinned by commit
   hash; minimal `permissions:`.
   *Verified by:* `quipu-check actions-pinned`; `quipu pin-actions` does the pinning.
7. Dependencies scanned, lockfile mandatory, SBOM generated; container images minimal, non-root,
   scanned.
8. Every security rule is **measured, not declared**: a scheduled job scans the exposed ports
   and tries to reach the origin directly. Both must match the declared state.

## 7. Infrastructure as code with OpenTofu

1. Infrastructure is written in **HCL** and run with **OpenTofu**.
   *Why:* OpenTofu is open source (MPL-2.0) under the Linux Foundation, while Terraform moved
   to the Business Source License in 2023; OpenTofu encrypts state natively; and HCL stays
   compatible with Terraform for teams that already use it.
2. Modules are **secure by default**: the insecure option is not available without an explicit
   variable and an ADR.
3. State is a secret: remote backend, encrypted, locked, restricted, never in the repository.
4. Pipeline: on PR `fmt`, `validate`, `tflint`, `tofu test`, policy checks, and the **plan
   posted as a PR comment**; on merge `apply` to staging; production `apply` only with
   approval; a scheduled `plan` opens an issue when the real infrastructure drifts.
5. OpenTofu provisions machines, networks, DNS and edge; configuration inside a machine belongs
   to versioned cloud-init or a configuration-management tool.

## 8. Agent-agnostic by design

1. Intelligence lives in the **repository** (files and deterministic scripts), not in an agent.
   Any agent, or a person with no agent, reaches the same result.
2. `AGENTS.md` is the canonical instruction file. Agent-specific files (such as `CLAUDE.md`)
   only import it.
3. Skills use the open Agent Skills format (`SKILL.md`) in `.agents/skills/`, synced to each
   agent's folder by a script.
4. The interview and generators are a **CLI**; agent skills only drive the CLI.
5. **No rule depends on an agent hook.** Gates live in git hooks and CI; agent hooks are
   optional accelerators.

## 9. Architecture documentation grows with the code

No off-the-shelf tool guarantees this: AI tools can draft an update, and generated docs can be
compared in CI, but nothing blocks a merge when hand-written documentation falls behind. Quipu
does it with a map and a gate.

1. Every architecture document is listed in a **docs map** with the code it describes.
   `quipu new service` and `quipu new app` create the document and its map entry.
   *Verified by:* `quipu-check docs-map`: every document exists, every glob still matches a file,
   every service and app is described.
2. On every pull request, the **Docs** check lists the documents whose code changed. Each one is
   updated in the same PR, or kept unchanged on purpose with a line in the PR description:
   `docs-unchanged: <document> — <reason>`. Without one of the two, the merge is blocked.
   *Why:* a reviewer cannot tell "decided not to update" from "did not see" without the reason.
   *Verified by:* `quipu-check docs-drift`, with a sticky comment on the PR.
3. Code references (`path`, `path:line`, `path::symbol`) resolve. Prefer `path::symbol`: lines
   move and the reference keeps "resolving" to the wrong place.
   *Verified by:* `quipu-check doc-refs`.
4. **A green check is not a review.** The check matches paths, not meaning. Before closing the
   PR, reread the flow for statements of state ("not yet", "zero today") and contracts the change
   made ambiguous.
5. An agent can draft the updates (skill `docs-update`), but a person decides.

## 10. The user manual is part of the product

1. Every feature users see is registered in `product/features.json` with `"audience": "user"`,
   and has a **manual section** in every manual language. `quipu new feature` creates both.
   *Verified by:* `quipu-check manual-coverage`: a new user feature without a section blocks;
   one that already lacked a section before the change only warns.
2. Each section is mapped to the code it describes, and the same Docs gate asks for it to be
   updated or justified when that code changes.
3. It is written for the person using the product: what it is; scenarios with preconditions
   stated in full, steps and expected result; alerts; troubleshooting. No code and no technical
   jargon. *Verified by:* `quipu-check manual-style`.
4. **Alerts** are intended behavior. A real defect is never an alert: it goes to
   **Troubleshooting** and becomes an issue. *Why:* warning every user about a bug they may never
   meet makes the product look less reliable than it is.
5. One section per feature, with front matter, so a person or an assistant answering questions
   can fetch exactly the section it needs.

## 11. Existing repositories adopt in steps

A rule that fails on day one is switched off on day two. A repository that already has code
adopts Quipu without moving it ([ADR-0010](../adr/0010-adopt-existing-repositories-with-a-baseline.md)).

1. Adoption **changes no existing code**: it adds files, a marked block in the agent
   instructions, and a manifest that lets it be undone exactly. *Verified by:* `quipu adopt --undo`.
2. What the files state becomes configuration; what Quipu deduces becomes a **question** for a
   person. *Why:* a wrong deduction written as configuration is a wrong fact everyone trusts.
3. Today's problems go to a **baseline**: they warn, a new problem blocks. The baseline **only
   shrinks**. *Verified by:* `quipu-check baseline`, which blocks an entry added without an ADR.
4. Each **level** of adoption (observe, protect the new, living documentation, complete) is an
   ADR of the project. Level 3 is the same gate a project born with Quipu has.
