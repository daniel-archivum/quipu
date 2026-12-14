# ADR-0003: HCL with OpenTofu for infrastructure

- Status: Accepted
- Date: 2026-12-14

## Context

Infrastructure that is configured by hand cannot be verified against code, and its
documentation turns into statements nobody can check. Quipu is a public, open-source project,
so the infrastructure tool's license matters as much as its features. Terraform moved to the
Business Source License in 2023; OpenTofu is its open-source fork (MPL-2.0) under the Linux
Foundation, reads the same HCL and encrypts state natively.

## Decision

- Infrastructure is written in **HCL** and run with **OpenTofu** by default.
- Modules stay compatible with Terraform where it costs little, so teams already on Terraform
  can adopt Quipu.
- The interview explains this choice to the user.

## Consequences

- CI runs `tofu`. Compatibility with Terraform is a goal, not a guarantee, and is tested only
  where a module claims it.
- State is treated as a secret: remote, encrypted, locked and restricted.
