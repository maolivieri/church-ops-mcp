# The optimizer — lives in church-ops

Decided 2026-12-16 ([ADR 0002](../harness/adr/0002-business-rules-live-in-church-ops.md)):
business rules and the schedule optimizer belong to
[church-ops](https://github.com/maolivieri/church-ops), the system that holds
the data. This server asks for a proposal through the API
(`POST /api/v1/schedule/proposals`, planned) and explains it.

## Reference implementation

Version 0 was built here first, before the decision, and is kept as the
reference for the church-ops ticket:
[https://github.com/maolivieri/church-ops-mcp/tree/9c3bb8acda71d9533d05bc4bd37921751b88d54d/packages/core](https://github.com/maolivieri/church-ops-mcp/tree/9c3bb8acda71d9533d05bc4bd37921751b88d54d/packages/core)
(commit `9c3bb8a`).

- Hard rules H1–H6: role, no duplicates, unavailability (hard, unlike the
  app's manual warning), monthly limit, one role per service except allowed
  pairs, locks.
- Objectives, lexicographic: S1 coverage, S2 fair rotation by share
  (services served ÷ services available), history as tie-break.
- Algorithm: hardest seat first → repair chains up to 3 people → fairness
  local search. Deterministic.
- Tests: examples, fast-check properties (no rule broken, locks kept,
  deterministic, locally fair) and a brute-force benchmark: 9 of 500 tiny,
  scarce churches one seat short of optimal coverage.

## What stays here

`packages/adapter-fixture/src/fake-proposal.ts` — a deliberately naive
stand-in so the MCP server can be tested without church-ops. It applies no
limits, no fairness and no combinations. Never judge a schedule by it.
