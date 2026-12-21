import type { Assignment, AttendanceRecord, Day, Service, Unavailability, Volunteer } from "./types.ts";

/** One volunteer's counts in a period. `scheduled = served + absent + pending`. */
export interface AttendanceRow {
  id: string;
  name: string;
  /** Services they were scheduled at (once per service, whatever the roles). */
  scheduled: number;
  /** Scheduled and came. */
  served: number;
  /** "Falta": scheduled and did not come. */
  absent: number;
  /** Scheduled, with no attendance record yet. */
  pending: number;
  /** "Ausência avisada": days of declared unavailability, scheduled or not. */
  declaredAbsences: number;
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Counts, per volunteer, how often they were scheduled, served, missed and
 * declared an absence in `from`–`to` (inclusive). Counting only: no rule, no
 * judgement. Falta and ausência avisada are never mixed. Ordered by `absent`
 * desc, `declaredAbsences` desc, name, id.
 */
export function buildAttendanceReport(input: {
  volunteers: Volunteer[];
  services: Service[];
  assignments: Assignment[];
  attendance: AttendanceRecord[];
  unavailability: Unavailability[];
  from: Day;
  to: Day;
}): AttendanceRow[] {
  const { from, to } = input;
  const inRange = (day: Day) => day >= from && day <= to;
  const serviceIds = new Set(input.services.filter((s) => inRange(s.date)).map((s) => s.id));

  const scheduledAt = new Map<string, Set<string>>();
  for (const a of input.assignments) {
    if (!serviceIds.has(a.serviceId)) continue;
    const set = scheduledAt.get(a.volunteerId) ?? new Set<string>();
    set.add(a.serviceId);
    scheduledAt.set(a.volunteerId, set);
  }
  const status = new Map<string, AttendanceRecord["status"]>();
  for (const r of [...input.attendance].sort((a, b) => byText(a.serviceId + a.volunteerId, b.serviceId + b.volunteerId))) {
    status.set(`${r.volunteerId}\u0000${r.serviceId}`, r.status);
  }
  const days = new Map<string, Set<Day>>();
  for (const u of input.unavailability) {
    if (!inRange(u.date)) continue;
    const set = days.get(u.volunteerId) ?? new Set<Day>();
    set.add(u.date);
    days.set(u.volunteerId, set);
  }

  const rows = input.volunteers.map((v): AttendanceRow => {
    let served = 0;
    let absent = 0;
    let pending = 0;
    const mine = scheduledAt.get(v.id) ?? new Set<string>();
    for (const serviceId of mine) {
      const s = status.get(`${v.id}\u0000${serviceId}`);
      if (s === "present") served++;
      else if (s === "absent") absent++;
      else pending++;
    }
    return { id: v.id, name: v.name, scheduled: mine.size, served, absent, pending, declaredAbsences: days.get(v.id)?.size ?? 0 };
  });
  return rows.sort(
    (a, b) => b.absent - a.absent || b.declaredAbsences - a.declaredAbsences || byText(a.name, b.name) || byText(a.id, b.id),
  );
}
