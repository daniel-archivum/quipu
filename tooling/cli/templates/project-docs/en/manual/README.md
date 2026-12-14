# User manual

How each feature works and how a person uses it on screen, in their words, not the code's. It
is read by people and by any assistant that answers questions about the product.

## How it stays current

1. Every feature users see is in `product/features.json` with `"audience": "user"`.
   `quipu new feature` registers it and creates its section in every manual language.
2. A new user feature without a section blocks the merge (`manual-coverage`).
3. Each section is mapped to the code it describes in `manual/_meta/map.yaml`; when that code changes,
   the **Docs** check asks for the section to be updated or justified, as for the architecture.
4. `manual-style` keeps the shape and the language: what it is, scenarios with preconditions,
   steps and expected result, troubleshooting; no code and no technical jargon.

## Writing rules

- Every statement is checked against the current code, not against another document.
- Preconditions are stated in full; they never send the reader to another scenario.
- **Alerts** are intended behavior. A real defect is never an alert: it goes to
  **Troubleshooting** and becomes an issue.
