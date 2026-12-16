# 0001 — A deterministic optimizer builds schedules; the LLM only explains

- **Status:** accepted; where the optimizer lives superseded by [0002](0002-business-rules-live-in-church-ops.md)
- **Date:** 2026-12-13

## Context

Leaders want to ask in plain language ("build January, Jim travels on the
17th") and get a schedule that respects coverage, monthly limits, fair
rotation and absences. An LLM can produce a plausible table, but nothing
guarantees the rules hold, the same request can give different schedules,
and "why is Pam on the 10th?" would be answered with a story, not the reason.

## Decision

- Scheduling is done by `buildSchedule` in `packages/core`: pure,
  deterministic, dependency-free, with hard rules (H) and lexicographic
  objectives (S).
- The MCP tools call it; the model chooses parameters and explains results
  from the proposal's data (steps, gaps with reasons, load and capacity).
- Saving is a separate, explicit step after the leader approves.
- v0 algorithm: greedy hardest-seat-first + repair chains + fairness local
  search, measured against brute force on small instances.

## Consequences

- Every promise is testable, including "for every input" ones (fast-check).
- Explanations are reproducible.
- S1 is not always optimal: measured at 9/500 tiny scarce instances one seat
  short (docs/optimizer.md). An exact search for coverage stays an option.
- No solver dependency: the core can be published and reused by church-ops.
