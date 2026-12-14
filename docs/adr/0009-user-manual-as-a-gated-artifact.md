# ADR-0009: The user manual is a gated artifact, keyed by a features registry

- Status: Accepted
- Date: 2026-12-14

## Context

A user manual is hard to create and harder to keep current. It is also read by assistants that
answer users' questions, where an outdated section becomes a wrong answer in production. A
generic tool cannot know which code is a "feature" in an arbitrary project.

## Decision

- Projects declare their features in `product/features.json` (`id`, `name`, `audience`).
- Every `audience: "user"` feature has a section per manual language, with front matter naming
  the feature. `manual-coverage` blocks new features without one; features that already lacked a
  section before the change only warn, so adopting the rule does not freeze a repository.
- Sections are mapped to code and go through the same docs gate as the architecture (ADR-0008).
- `manual-style` enforces the shape (what it is, scenarios with preconditions, steps and expected
  result, troubleshooting) and keeps code and technical jargon out. Allowed terms are configurable.
- Markdown with labels, not Gherkin: the manual is prose for people; Gherkin stays for business
  rules (ADR-0001).

## Consequences

- One more file to maintain (`product/features.json`), created by `quipu new feature`.
- The jargon list is a heuristic per language; a product whose users genuinely use a term (for
  example "API" for a developer product) allows it in `quipu.config.json`.
