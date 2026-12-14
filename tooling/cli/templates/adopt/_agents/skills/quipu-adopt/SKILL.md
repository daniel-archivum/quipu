---
name: quipu-adopt
description: Finish adopting Quipu in this repository by asking the person the questions Quipu could not answer from the code, then applying the answers. Use after `quipu adopt`, when .quipu/answers.json has open questions, or when asked to raise the adoption level.
---

# Finish the adoption of Quipu

`quipu adopt` read the repository without changing its code. What the files state became
configuration; what Quipu only deduced became a question in `.quipu/answers.json`. The report
with everything it found is `.quipu/adoption-report.md`.

1. Read `.quipu/adoption-report.md`, then `.quipu/answers.json`.
2. For each question with `"answer": null`, **ask the person**. Show the suggestion and the
   evidence file, and explain the options in one sentence each. Never answer from the
   suggestion alone: a suggestion is a deduction, not a fact.
3. Write each answer in its `answer` field, exactly one of `options`.
4. Run `node .quipu/tooling/cli/bin/quipu.mjs adopt --update`. It configures the answered units,
   creates their architecture documents and removes fixed problems from the baseline.
5. Show the person the diff and the new report. Commit only what they agree with.

## Raising the level

Each level is a decision: write an ADR (`quipu new adr "Raise Quipu adoption to level N"`) with
the reason and what changes, then set `adoption.level` and `adoption.adr` in quipu.config.json.
Level 3 requires an empty baseline.

## The baseline

`.quipu/baseline.json` lists the problems that existed on the day of adoption: they warn, new ones
block. It only shrinks. Fix problems and run `quipu baseline prune`; never add an entry to make a
check pass, unless an ADR records why and the entry cites it in `"adr"`.

Never approve nor merge a pull request: that decision belongs to a person.
