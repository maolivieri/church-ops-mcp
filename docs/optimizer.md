# The optimizer

`buildSchedule(input) → Proposal` in `packages/core/src/optimizer.ts`.

**Deterministic:** the same input gives the same schedule, whatever the order
of the input lists (tested). No randomness; every tie ends at the id.

## Input and output

- **In:** the ministry (roles, people needed per role, monthly limit, allowed
  role pairs), volunteers (roles, personal limit), the services to plan,
  unavailability, history (previous months), locked assignments.
- **Out:** assignments; how each was decided (`locked`, `greedy`, `repair`,
  `improve`); gaps with the reason each qualified person could not take the
  seat; locks that break a rule (kept, or dropped if they can never be valid);
  load and capacity per person.

## Hard rules — never broken

| # | Rule | church-ops |
| - | ---- | ---------- |
| H1 | Only people who serve in the role | R1 (blocks) |
| H2 | Same person, same role, same service: once | R2 (blocks) |
| H3 | Nobody on a day they marked unavailable | R4 is a warning for manual scheduling; the optimizer never proposes it. A leader forces it with a lock |
| H4 | At most the monthly limit of services per person (ministry default, personal override). Two roles at one service count as one service | — |
| H5 | One role per service, except allowed pairs (vocals + acoustic guitar) | R3 is a warning |
| H6 | Locked assignments stay. Locks breaking H1 or H2 are dropped and reported; others are kept and reported | — |

## Objectives — in order, no weights

| # | Objective | Status |
| - | --------- | ------ |
| S1 | Cover as many seats as possible | v0 |
| S2 | Fair rotation: each person's **share** — services served ÷ services they were available for — as even as possible (the sorted list of shares, highest first, as small as possible). Previous months break ties | v0 |
| S3 | Spacing: avoid the same person on consecutive Sundays | ticket |
| S4 | Mix partners: avoid pairs who played together often (recent weighs more) | ticket |
| S5 | Preferences (time, service) | ticket |
| S6 | Stability: when re-planning, change as little as possible | ticket (needed by `swap`) |

Share, not count: someone available every Sunday should serve more than
someone available twice.

## Algorithm

1. **Locks** go in first (H6).
2. **Greedy, hardest seat first:** the open seat with the fewest valid
   candidates; ties by date, time, role order. The seat goes to the candidate
   whose share would be lowest after taking it; then fewer services this
   month; then fewer in history; then id.
3. **Repair:** for a seat nobody can take, find someone blocked only by H4 or
   H5, take them out of one service, give them the seat and refill what they
   left — recursively, up to 3 people (`REPAIR_DEPTH`). Applied only if every
   freed seat is refilled.
4. **Improve (S2):** reassign single seats while the rotation gets strictly
   fairer. Ends where no single reassignment is fairer (property-tested).

## How it is tested

- Examples in a leader's words (`optimizer.test.ts`).
- Properties on random churches (`properties.test.ts`, fast-check): no hard
  rule broken outside locks; no role over-filled; valid locks kept; a gap is
  reported only if nobody can take it in the final schedule; deterministic;
  fair at the end.
- **Benchmark against brute force** (`benchmark.test.ts`): 500 tiny,
  deliberately scarce churches where every schedule can be searched.

## Measured limits

S1 is not always optimal. In the benchmark (seed 42), **9 of 500** instances
cover one seat fewer than possible. Deeper repair chains (5 or 8 people) do
not change the number: those cases need the whole month reorganised (for
example, putting one person in an allowed pair at one service to free
another person for a different Sunday). The benchmark is a regression guard:
the limits only go down.

On the fixture church (21 volunteers, 5 Sundays, 7 seats each) the optimizer
fills 35/35 in about 25 ms.

Why not an integer-programming solver? It would make S1 exact, but adds a heavy
dependency to a package meant to have none, and makes "why Pam on the 10th?"
harder to answer. The benchmark measures what that costs; if the distance
matters in practice, S1 can move to an exact search on the coverage problem
alone while S2–S6 stay as they are.
