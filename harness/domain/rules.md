# Business rules

**This repository has no business rules** (ADR 0002, 2026-12-16): who may
serve where, monthly limits, allowed role pairs and how a schedule is built
live in church-ops (its `harness/domain/rules.md`). Rows H1–H6 and S1–S2 were
moved there; the reference implementation is commit `9c3bb8a`
(docs/optimizer.md).

What this repository promises, as product rules:

| #  | Rule | Enforced in | Tested in |
| -- | ---- | ----------- | --------- |
| ~~H1–H6~~ | ~~hard scheduling rules~~ — moved to church-ops | — | — |
| ~~S1–S2~~ | ~~coverage, fair rotation~~ — moved to church-ops | — | — |
| P1 | Analyses in `packages/core` are deterministic | `packages/core` | (with the analyses) |
| P2 | The LLM never writes a schedule church-ops did not propose; saving needs the leader's approval | server (planned) | — |
| P3 | No real personal data, lyrics or chords in the repository | `adapter-fixture` generator | `fixture.test.ts` |
| P4 | The server acts only as the leader who uses it — no credentials of its own | `adapter-church-ops` (planned) | — |
