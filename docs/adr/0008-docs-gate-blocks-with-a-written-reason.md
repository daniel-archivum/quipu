# ADR-0008: The docs gate blocks, and a written reason is the way through

- Status: Accepted
- Date: 2026-12-14

## Context

Architecture documentation falls behind the code because nothing stops it. Tools that exist
either draft updates with AI (useful, but they decide nothing) or compare generated docs with
committed ones (only for docs generated from code). A gate that only comments is learned to be
ignored. A gate that blocks with no way through is bypassed, because a mapped path changing does
not always change what a document says.

## Decision

- A docs map lists each document with the code it describes. Generators add entries.
- On every pull request, `docs-drift` lists documents whose code changed and that were not
  touched. Each must be updated in the PR, or justified in the PR description with
  `docs-unchanged: <document> — <reason>` (at least 10 characters).
- The check blocks by default. The PR description is edited to justify, and the workflow re-runs
  on `edited`.
- The report is also posted as a sticky comment, one per map (architecture, manual).

## Consequences

- Reviewers see every "left unchanged on purpose" with its reason.
- The map must be kept accurate: `docs-map` fails on missing documents, globs that match nothing,
  and services or apps that no document describes.
- Path matching cannot see statements that became false elsewhere; the principles say so, and the
  `docs-update` skill asks for an end-to-end reread.
