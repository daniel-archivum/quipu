---
name: docs-update
description: Keep the architecture documents and the user manual in step with the code in the same pull request. Use after changing code, when the Docs check reports drift, or when adding a feature users will see.
---

# Keep documentation in step with the code

The Docs check (`quipu-check docs-drift`) lists every architecture document and manual section
whose code changed in this branch. Each one needs a decision before the merge.

1. Run `npx quipu-check docs-drift --base origin/main` to get the list.
2. For each document, **open it and read it**. Never decide from its name.
3. If what it says is no longer true, update it in this branch. Verify every new statement in the
   code (cite `path::symbol` in the architecture), never in another document.
4. If the change does not affect what it says, add a line to the PR description:
   `docs-unchanged: <document> — <specific reason>`. "No impact" is not a reason; say why.
5. Then reread the flow end to end for what the check cannot see: statements of state ("not
   yet", "zero today", measured numbers) and contracts the change made ambiguous.

## When users will see something new

1. `npx quipu new feature <area.name> "<title>" --sources "<globs of the code>"` registers it
   and creates its section in every manual language.
2. Write for the person using the product: what it is, one scenario per path (positive and
   negative) with preconditions stated in full, steps, expected result, alerts for intended
   behavior, and troubleshooting. No code and no technical terms.
3. A defect you find is never an alert: it goes to Troubleshooting, and you open an issue.
4. Run `npx quipu-check manual-style` and `npx quipu-check manual-coverage`.

Never approve nor merge the pull request: that decision belongs to a person.
