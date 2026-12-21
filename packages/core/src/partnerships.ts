import type { Day, History, Volunteer } from "./types.ts";

export interface PartnershipPerson {
  id: string;
  /** First name. */
  name: string;
}

export interface TogetherPair {
  a: PartnershipPerson;
  b: PartnershipPerson;
  /** Services in the range where both served. */
  count: number;
}

export interface NeverPair {
  a: PartnershipPerson;
  b: PartnershipPerson;
}

export interface Partnerships {
  /** Pairs that served together at least once: most services first, then by name. */
  together: TogetherPair[];
  /** Pairs scheduled in the range who never served together, by name. */
  never: NeverPair[];
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const byPerson = (a: PartnershipPerson, b: PartnershipPerson) => byText(a.name, b.name) || byText(a.id, b.id);

/**
 * Read-only count of how many services each pair of volunteers served at
 * together in a range. Only people scheduled at least once in the range are
 * considered. Someone recorded as absent at a service did not serve there;
 * with no attendance record, being scheduled counts. Two roles at one service
 * count once. Shows data only — it decides nothing about a schedule.
 *
 * With `volunteer` (an id), only that person's pairs are returned, with `a`
 * always being them. Throws if the id is not in `volunteers`.
 */
export function partnerships(
  volunteers: Volunteer[],
  history: History,
  range: { from: Day; to: Day },
  volunteer?: string,
): Partnerships {
  const people = new Map<string, PartnershipPerson>();
  for (const v of volunteers) people.set(v.id, { id: v.id, name: v.name });
  if (volunteer !== undefined && !people.has(volunteer)) {
    throw new Error(`Volunteer "${volunteer}" is not in this ministry`);
  }

  const inRange = new Set(history.services.filter((s) => s.date >= range.from && s.date <= range.to).map((s) => s.id));
  const absent = new Set(history.attendance.filter((r) => r.status === "absent").map((r) => `${r.serviceId}\n${r.volunteerId}`));

  const scheduled = new Set<string>();
  const served = new Map<string, Set<string>>();
  for (const a of history.assignments) {
    if (!inRange.has(a.serviceId) || !people.has(a.volunteerId)) continue;
    scheduled.add(a.volunteerId);
    if (absent.has(`${a.serviceId}\n${a.volunteerId}`)) continue;
    if (!served.has(a.serviceId)) served.set(a.serviceId, new Set());
    served.get(a.serviceId)!.add(a.volunteerId);
  }

  const counts = new Map<string, number>();
  for (const ids of served.values()) {
    const sorted = [...ids].sort(byText);
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const key = `${sorted[i]}\n${sorted[j]}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
  }
  const countOf = (x: string, y: string) => counts.get(x < y ? `${x}\n${y}` : `${y}\n${x}`) ?? 0;

  const ids = [...scheduled].sort(byText);
  const together: TogetherPair[] = [];
  const never: NeverPair[] = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      let a = people.get(ids[i]!)!;
      let b = people.get(ids[j]!)!;
      if (volunteer !== undefined) {
        if (a.id !== volunteer && b.id !== volunteer) continue;
        if (b.id === volunteer) [a, b] = [b, a];
      } else if (byPerson(a, b) > 0) {
        [a, b] = [b, a];
      }
      const count = countOf(a.id, b.id);
      if (count > 0) together.push({ a, b, count });
      else never.push({ a, b });
    }
  }
  together.sort((x, y) => y.count - x.count || byPerson(x.a, y.a) || byPerson(x.b, y.b));
  never.sort((x, y) => byPerson(x.a, y.a) || byPerson(x.b, y.b));
  return { together, never };
}
