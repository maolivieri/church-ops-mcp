import type { Assignment, Ministry, Volunteer } from "./types.ts";

/**
 * Hard rules: a schedule the optimizer proposes never breaks one. Codes are
 * stable so tests, explanations and tickets can cite them.
 *
 * | Code              | Rule | Mirrors church-ops |
 * | ----------------- | ---- | ------------------ |
 * | `not-qualified`   | H1 — only people who serve in the role | R1 (blocks) |
 * | `already-in-role` | H2 — same person, same role, same service: once | R2 (blocks) |
 * | `unavailable`     | H3 — nobody on a day they marked unavailable | R4 is only a warning in the app; here it is hard. A leader can still force it with a locked assignment |
 * | `monthly-limit`   | H4 — at most the monthly limit of services per person | — |
 * | `other-role`      | H5 — one role per service, unless the pair is an allowed combo | R3 is a warning in the app |
 *
 * H6 (locked assignments never change) is structural: see the optimizer.
 */
export type HardRule = "not-qualified" | "already-in-role" | "unavailable" | "monthly-limit" | "other-role";

export const RULE_ID: Record<HardRule, string> = {
  "not-qualified": "H1",
  "already-in-role": "H2",
  unavailable: "H3",
  "monthly-limit": "H4",
  "other-role": "H5",
};

export interface SlotCheck {
  ministry: Ministry;
  volunteer: Volunteer;
  serviceId: string;
  serviceDate: string;
  roleId: string;
  /** Days this volunteer marked unavailable. */
  unavailableDays: ReadonlySet<string>;
  /** Everything already decided for the month (locked + chosen so far). */
  assignments: readonly Assignment[];
}

export function limitOf(ministry: Ministry, volunteer: Volunteer): number {
  return volunteer.monthlyLimit ?? ministry.monthlyLimit;
}

export function isAllowedCombo(ministry: Ministry, a: string, b: string): boolean {
  return ministry.allowedCombos.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}

/** Services (not assignments) a volunteer has in `assignments`. */
export function servicesOf(volunteerId: string, assignments: readonly Assignment[]): Set<string> {
  return new Set(assignments.filter((a) => a.volunteerId === volunteerId).map((a) => a.serviceId));
}

/** Every hard rule the assignment would break; empty means it is allowed. */
export function violations(check: SlotCheck): HardRule[] {
  const { ministry, volunteer, serviceId, serviceDate, roleId, unavailableDays, assignments } = check;
  const out: HardRule[] = [];
  if (!volunteer.roleIds.includes(roleId)) out.push("not-qualified");
  const mineHere = assignments.filter((a) => a.volunteerId === volunteer.id && a.serviceId === serviceId);
  if (mineHere.some((a) => a.roleId === roleId)) out.push("already-in-role");
  else if (mineHere.some((a) => !isAllowedCombo(ministry, a.roleId, roleId))) out.push("other-role");
  if (unavailableDays.has(serviceDate)) out.push("unavailable");
  const services = servicesOf(volunteer.id, assignments);
  if (!services.has(serviceId) && services.size >= limitOf(ministry, volunteer)) out.push("monthly-limit");
  return out;
}
