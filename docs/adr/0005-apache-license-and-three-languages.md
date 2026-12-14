# ADR-0005: Apache-2.0 and documentation in three languages

- Status: Accepted
- Date: 2026-12-14

## Context

Quipu is meant to be contributed to the community. Its authors and first users write in
Portuguese, and the projects it targets are spread across the Americas.

## Decision

- License: **Apache-2.0**, for its explicit patent grant.
- User-facing documentation in **English, Portuguese (Brazil) and Spanish** from the start.
  English is the reference version: when translations disagree, English wins and the
  disagreement is a bug.
- ADRs and code comments are in English only.
- Documents generated inside a user's project follow the language chosen in the interview.

## Consequences

- Every change to user-facing documentation updates the three languages in the same PR. A check
  that compares headings across languages is needed.
