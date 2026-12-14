# Architecture

How the system **is**, verified against the code. Plans live in issues; decisions in
`decisions/`.

## How this folder stays current

1. Every document is listed in `architecture/_meta/map.yaml` with the code it describes.
2. On every pull request, the **Docs** check lists the documents whose code changed. Each one is
   updated in the same PR, or kept on purpose with a line in the PR description:
   `docs-unchanged: <document> — <reason>`. Without one of the two, the merge is blocked.
3. `quipu new service` and `quipu new app` create the document and its map entry, so nothing is
   born undocumented. A service or app missing from the map fails `docs-map`.
4. Cite code as `path::symbol`; `doc-refs` checks that it resolves.

## Two things the check cannot see

The check matches paths, not meaning. Before closing a PR, reread the flow you changed and look
for **statements of state** ("not yet", "zero today", a measured number) and **contracts the change
made ambiguous**. Date every statement of state, or do not write it.
