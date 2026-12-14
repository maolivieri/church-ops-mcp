import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { type Assignment, type Ministry, type ScheduleInput, buildSchedule, violations } from "../src/index.ts";

/**
 * Properties checked on random churches. Whatever the input, the optimizer
 * must never break a hard rule, never touch a lock, be deterministic, report
 * only seats nobody can take, and stop where no single move is fairer.
 */

const ROLES = ["vocals", "keys", "drums", "bass"];
const DAYS = ["2027-01-03", "2027-01-10", "2027-01-17", "2027-01-24", "2027-01-31"];

const arbInput: fc.Arbitrary<ScheduleInput> = fc
  .record({
    needed: fc.tuple(fc.integer({ min: 1, max: 2 }), fc.integer({ min: 0, max: 1 }), fc.integer({ min: 1, max: 1 }), fc.integer({ min: 0, max: 1 })),
    combo: fc.boolean(),
    monthlyLimit: fc.integer({ min: 1, max: 3 }),
    days: fc.integer({ min: 1, max: 5 }),
    people: fc.array(
      fc.record({
        roles: fc.subarray(ROLES, { minLength: 1 }),
        limit: fc.option(fc.integer({ min: 1, max: 4 }), { nil: undefined }),
        away: fc.subarray(DAYS),
      }),
      { minLength: 1, maxLength: 8 },
    ),
    lockSeed: fc.array(fc.tuple(fc.nat(), fc.nat(), fc.nat()), { maxLength: 3 }),
  })
  .map(({ needed, combo, monthlyLimit, days, people, lockSeed }) => {
    const ministry: Ministry = {
      id: "m",
      name: "Louvor",
      roles: ROLES.map((id, i) => ({ id, name: id, needed: needed[i]! })).filter((r) => r.needed > 0),
      monthlyLimit,
      allowedCombos: combo ? [["vocals", "keys"]] : [],
    };
    const volunteers = people.map((p, i) => ({
      id: `v${i}`,
      name: `V${i}`,
      roleIds: p.roles,
      ...(p.limit === undefined ? {} : { monthlyLimit: p.limit }),
    }));
    const services = DAYS.slice(0, days).map((date) => ({ id: date, title: "Culto", date, time: "10:00" }));
    const unavailability = people.flatMap((p, i) => p.away.map((date) => ({ volunteerId: `v${i}`, date })));
    const locked: Assignment[] = lockSeed.map(([v, s, r]) => {
      const volunteer = volunteers[v % volunteers.length]!;
      return {
        volunteerId: volunteer.id,
        serviceId: services[s % services.length]!.id,
        roleId: volunteer.roleIds[r % volunteer.roleIds.length]!,
      };
    });
    return { ministry, volunteers, services, unavailability, locked };
  });

function check(input: ScheduleInput, a: Assignment, all: Assignment[]) {
  const volunteer = input.volunteers.find((v) => v.id === a.volunteerId)!;
  const service = input.services.find((s) => s.id === a.serviceId)!;
  return violations({
    ministry: input.ministry,
    volunteer,
    serviceId: a.serviceId,
    serviceDate: service.date,
    roleId: a.roleId,
    unavailableDays: new Set(input.unavailability.filter((u) => u.volunteerId === volunteer.id).map((u) => u.date)),
    assignments: all.filter((x) => x !== a),
  });
}

const RUNS = { numRuns: 300 };

describe("optimizer properties", () => {
  it("never breaks a hard rule outside what the leader locked", () => {
    fc.assert(
      fc.property(arbInput, (input) => {
        const p = buildSchedule(input);
        p.assignments.forEach((a, i) => {
          if (p.steps[i] !== "locked") expect(check(input, a, p.assignments)).toEqual([]);
        });
      }),
      RUNS,
    );
  });

  it("never fills a role beyond what the service needs, except with locks", () => {
    fc.assert(
      fc.property(arbInput, (input) => {
        const p = buildSchedule(input);
        for (const s of input.services) {
          for (const r of input.ministry.roles) {
            const here = p.assignments.filter((a, i) => a.serviceId === s.id && a.roleId === r.id && p.steps[i] !== "locked");
            const locks = p.assignments.filter((a, i) => a.serviceId === s.id && a.roleId === r.id && p.steps[i] === "locked");
            expect(here.length).toBeLessThanOrEqual(Math.max(0, r.needed - locks.length));
          }
        }
      }),
      RUNS,
    );
  });

  it("keeps every valid lock exactly as given", () => {
    fc.assert(
      fc.property(arbInput, (input) => {
        const p = buildSchedule(input);
        const dropped = new Set(p.lockedProblems.filter((x) => !x.kept).map((x) => x.assignment));
        for (const lock of input.locked ?? []) {
          if (dropped.has(lock)) continue;
          expect(p.assignments).toContainEqual(lock);
        }
      }),
      RUNS,
    );
  });

  it("only reports a gap when nobody can take the seat in the final schedule", () => {
    fc.assert(
      fc.property(arbInput, (input) => {
        const p = buildSchedule(input);
        for (const gap of p.gaps) {
          for (const v of input.volunteers) {
            const a = { serviceId: gap.seat.serviceId, roleId: gap.seat.roleId, volunteerId: v.id };
            expect(check(input, a, [...p.assignments, a]).length).toBeGreaterThan(0);
          }
        }
        expect(p.metrics.filled + p.gaps.length).toBe(p.metrics.seats);
      }),
      RUNS,
    );
  });

  it("is deterministic", () => {
    fc.assert(
      fc.property(arbInput, (input) => {
        expect(buildSchedule(input)).toEqual(buildSchedule(structuredClone(input)));
      }),
      { numRuns: 100 },
    );
  });

  it("stops at a fair point: no single reassignment makes the rotation fairer", () => {
    fc.assert(
      fc.property(arbInput, (input) => {
        const p = buildSchedule(input);
        const current = shares(input, p);
        p.assignments.forEach((a, i) => {
          if (p.steps[i] === "locked") return;
          for (const w of input.volunteers) {
            if (w.id === a.volunteerId) continue;
            const moved = { ...a, volunteerId: w.id };
            const next = p.assignments.map((x, j) => (j === i ? moved : x));
            if (check(input, moved, next).length > 0) continue;
            expect(lexLess(shares(input, { ...p, assignments: next }), current)).toBe(false);
          }
        });
      }),
      { numRuns: 150 },
    );
  });
});

function shares(input: ScheduleInput, p: { assignments: Assignment[]; metrics: { capacity: Record<string, number> } }) {
  return input.volunteers
    .filter((v) => (p.metrics.capacity[v.id] ?? 0) > 0)
    .map((v) => new Set(p.assignments.filter((a) => a.volunteerId === v.id).map((a) => a.serviceId)).size / p.metrics.capacity[v.id]!)
    .sort((a, b) => b - a);
}

function lexLess(a: number[], b: number[]) {
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i]! - b[i]!) > 1e-9) return a[i]! < b[i]!;
  }
  return false;
}
