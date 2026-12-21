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

## 2026-12-16 — #3 MCP server with get_schedule
- Added `packages/server` (stdio): `get_schedule`, `church-ops://roster`, `church-ops://schedule/{yyyy-mm}`. Tests use a real `Client` over `InMemoryTransport`.
- Fixture got `scheduledMonth` (off by default; bass open at the first service, drums at the last). The server's `fixture` source turns it on.
- Watch out: `CHURCH_OPS_SOURCE` has no default on purpose; `CHURCH_OPS_MINISTRY` (default `worship`) only feeds the resources.

## 2026-12-16 — #4 list_availability tool
- Added `list_availability` (packages/server/src/availability.ts): per service and role, available / unavailable (with note), informative assigned: true, optional role and volunteer filters (unknown id is an error).
- Watch out: the fixture draws random absences; tests that need a given one add it with saveUnavailability, or use explicit data in the pure function. The monthly limit is church-ops rule and stays out.

## 2026-12-21 — #5 record_unavailability tool
- Added `record_unavailability` (packages/server/src/unavailability.ts): name→id by exact first name (case/accents ignored) or id, calendar date validation without `Date`, existing days filtered before `saveUnavailability`. Two-step write = `dryRun` first, then the same call; the client asks the leader (`readOnlyHint: false`, `idempotentHint: true`).
- Watch out: `FixtureSource` data arrays are shared across instances; in tests reassign (`source.data.x = [...]`) instead of `push`, or later tests see the change.

## 2026-12-21 — #6 attendance_report tool
- Added `buildAttendanceReport` (core/attendance.ts, pure counting) and `attendance_report` (server): per volunteer scheduled (1 per service), served, absent (falta), pending (no record), declaredAbsences (ausência avisada). Period `from`/`to` inclusive, max 366 days; `isCalendarDay`/`daysBetween` added to core calendar (no `Date`).
- Watch out: a church-ops refusal (leaders only) is just a thrown error from `getHistory`, passed on as the tool error. The real attendance format is still provisional.
