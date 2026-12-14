# Business rules

Number rules so tickets, pull requests and tests can cite them. Never
renumber; retire a rule by striking it through. **H** = hard rule (never
broken by the optimizer), **S** = objective (in priority order), **P** =
product rule. Full detail in [docs/optimizer.md](../../docs/optimizer.md).

| #  | Rule | Enforced in | Tested in |
| -- | ---- | ----------- | --------- |
| H1 | Only people who serve in the role | `violations` (`not-qualified`), `packages/core/src/rules.ts` | `rules.test.ts`, `properties.test.ts` |
| H2 | Same person, same role, same service: once | `violations` (`already-in-role`) | `rules.test.ts` |
| H3 | Nobody on a day they marked unavailable (a lock can force it) | `violations` (`unavailable`) | `rules.test.ts`, `optimizer.test.ts` — "never schedules Jim…" |
| H4 | Monthly limit per person; personal limit overrides the ministry's; two roles at one service count once | `violations` (`monthly-limit`), `limitOf` | `rules.test.ts` |
| H5 | One role per service unless the pair is allowed | `violations` (`other-role`), `isAllowedCombo` | `rules.test.ts`, `optimizer.test.ts` — "lets Pam sing and play keys…" |
| H6 | Locks stay; locks breaking H1/H2 are dropped and reported | `applyLocks`, `packages/core/src/optimizer.ts` | `optimizer.test.ts`, `properties.test.ts` |
| S1 | Cover as many seats as possible; report each gap with reasons | `greedy`, `repair` | `benchmark.test.ts`, `properties.test.ts` |
| S2 | Fair rotation by share (load ÷ capacity); history breaks ties | `fairest`, `improve` | `optimizer.test.ts`, `properties.test.ts` — "stops at a fair point" |
| P1 | The optimizer is deterministic | whole core | `properties.test.ts`, `optimizer.test.ts` |
| P2 | The LLM never writes a schedule the optimizer did not produce; saving needs the leader's approval | server (planned) | — |
| P3 | No real personal data, lyrics or chords in the repository | `adapter-fixture` generator | `fixture.test.ts` |
