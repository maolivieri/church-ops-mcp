# 0002 — Business rules and the optimizer live in church-ops

- **Status:** accepted
- **Date:** 2026-12-16
- **Supersedes:** where 0001 put the optimizer (0001's principle stands: the
  LLM explains, deterministic code decides)

## Context

Version 0 of the optimizer was built in `packages/core` of this repository,
with its own copy of church-ops' rules (who may serve in a role, no
duplicates, warnings for two roles or an unavailable day). Two copies of a
rule drift; and the app could never offer "build the schedule" without an
LLM. The maintainer asked: shouldn't the rules live in church-ops, with the
MCP only reading?

## Decision

- Business rules — data **and** logic — and the schedule optimizer live in
  church-ops, next to the data. church-ops exposes a proposal endpoint that
  returns assignments with reasons, and saves only on a separate request.
- This server is a thin, safe interface over the church-ops API: tools,
  resources, prompts, sign-in, the two-step write, explanations from the data
  returned, and read-only analyses.
- It acts as the leader who uses it, with that leader's own credentials.
- The v0 code stays as the reference implementation (commit `9c3bb8a`) for
  the church-ops ticket; church-ops agents cannot read other repositories, so
  the ticket carries the rules and acceptance criteria in its text.

## Consequences

- One rule, one place; the app and the server cannot disagree.
- This server cannot build a real schedule without church-ops: tests use a
  deliberately naive fake (`fake-proposal.ts`); demos run against church-ops
  locally (PGlite + fictitious seed).
- The scheduling work becomes church-ops tickets, built by its agents.
