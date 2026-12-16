# Progress and lessons

Append-only notes the agents leave for the next run. Newest at the bottom.
One entry per pull request at most; keep each to a few lines.

<!-- Format:
## YYYY-MM-DD — #N short title
- Learned: …
- Watch out: …
-->

## 2026-12-13 — bootstrap
- Built by hand (not by ticket): monorepo, kit v1.3 (autonomy `auto`), core
  types + rules H1–H6 + optimizer v0 (S1, S2), fixture adapter, 31 tests.
- Learned: deeper repair chains (5, 8) do not close the last coverage misses
  in the brute-force benchmark — those need the month reorganised.
- Watch out: TypeScript runs on Node type stripping — `.ts` imports, no enums.
  typescript-eslint supports TypeScript < 6.1, so TypeScript is pinned to ~6.0.

## 2026-12-16 — rules move to church-ops (ADR 0002)
- Removed rules, optimizer and their tests from `packages/core`; reference is
  commit 9c3bb8a. `DataSource.proposeSchedule` asks church-ops.
- Watch out: a ticket that needs a business rule belongs in church-ops — say
  so and stop. `fake-proposal.ts` is naive on purpose; don't "improve" it
  into a second optimizer.
