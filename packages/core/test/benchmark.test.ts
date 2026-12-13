import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { type Assignment, type ScheduleInput, buildSchedule, violations } from "../src/index.ts";

/**
 * S1 against the true optimum. On instances small enough to search every
 * schedule, count how often the heuristic covers fewer seats than possible.
 * This is the answer to "why not an integer-programming solver?": measure the
 * distance instead of assuming it.
 *
 * Measured (seed 42, 500 tiny and deliberately scarce churches): 9 below the
 * optimum, each by one seat. Deeper repair chains (5, 8) do not change it: the
 * misses need the whole month reorganised (see docs/optimizer.md). The limits
 * below are a regression guard — lower them when the optimizer improves.
 */
const MAX_MISSES = 9;
const MAX_DISTANCE = 1;

const ROLES = ["vocals", "keys", "drums"];
const DAYS = ["2027-01-03", "2027-01-10", "2027-01-17"];

const arbTiny: fc.Arbitrary<ScheduleInput> = fc
  .record({
    days: fc.integer({ min: 1, max: 3 }),
    limit: fc.integer({ min: 1, max: 2 }),
    combo: fc.boolean(),
    people: fc.array(
      fc.record({ roles: fc.subarray(ROLES, { minLength: 1 }), away: fc.subarray(DAYS, { maxLength: 1 }) }),
      { minLength: 1, maxLength: 5 },
    ),
  })
  .map(({ days, limit, combo, people }) => ({
    ministry: {
      id: "m",
      name: "m",
      roles: ROLES.map((id) => ({ id, name: id, needed: 1 })),
      monthlyLimit: limit,
      allowedCombos: combo ? ([["vocals", "keys"]] as [string, string][]) : [],
    },
    volunteers: people.map((p, i) => ({ id: `v${i}`, name: `V${i}`, roleIds: p.roles })),
    services: DAYS.slice(0, days).map((date) => ({ id: date, title: "c", date, time: "10:00" })),
    unavailability: people.flatMap((p, i) => p.away.map((date) => ({ volunteerId: `v${i}`, date }))),
  }));

function optimum(input: ScheduleInput): number {
  const seats = input.services.flatMap((s) => input.ministry.roles.map((r) => ({ s, r })));
  let best = 0;
  const chosen: Assignment[] = [];
  const go = (i: number, filled: number) => {
    if (filled + (seats.length - i) <= best) return;
    if (i === seats.length) {
      best = Math.max(best, filled);
      return;
    }
    const { s, r } = seats[i]!;
    for (const v of input.volunteers) {
      const rules = violations({
        ministry: input.ministry,
        volunteer: v,
        serviceId: s.id,
        serviceDate: s.date,
        roleId: r.id,
        unavailableDays: new Set(input.unavailability.filter((u) => u.volunteerId === v.id).map((u) => u.date)),
        assignments: chosen,
      });
      if (rules.length > 0) continue;
      chosen.push({ serviceId: s.id, roleId: r.id, volunteerId: v.id });
      go(i + 1, filled + 1);
      chosen.pop();
    }
    go(i + 1, filled);
  };
  go(0, 0);
  return best;
}

describe("coverage benchmark (S1) against brute force", () => {
  it("stays within the measured distance of the optimum on small instances", () => {
    const misses: { got: number; best: number }[] = [];
    fc.assert(
      fc.property(arbTiny, (input) => {
        const got = buildSchedule(input).metrics.filled;
        const best = optimum(input);
        expect(got).toBeLessThanOrEqual(best);
        if (got < best) misses.push({ got, best });
      }),
      { numRuns: 500, seed: 42 },
    );
    // Record the distance; the threshold is the claim the README makes.
    expect(misses.length).toBeLessThanOrEqual(MAX_MISSES);
    for (const m of misses) expect(m.best - m.got).toBeLessThanOrEqual(MAX_DISTANCE);
  });
});
