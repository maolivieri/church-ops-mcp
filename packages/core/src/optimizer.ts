import type { Assignment, History, Ministry, Service, Unavailability, Volunteer } from "./types.ts";
import { type HardRule, violations } from "./rules.ts";

/**
 * The scheduling optimizer. Deterministic: the same input always gives the
 * same schedule (no randomness; every tie is broken by a stable order).
 *
 * Hard rules H1–H6 are never broken (see `rules.ts`). Among valid schedules
 * it prefers, in this order (lexicographic, no weights):
 *   S1 cover as many seats as possible;
 *   S2 fair rotation — each person's share of the services they could serve
 *      (`load / capacity`) as even as possible, previous months as tie-break.
 * S3–S6 (spacing, mixing partners, preferences, stability) come as tickets.
 *
 * Steps: fill the hardest seat first (fewest candidates) with the fairest
 * candidate → repair gaps with chains of up to 3 moves → improve fairness by
 * reassigning single seats until nothing improves. See docs/optimizer.md.
 */

export interface ScheduleInput {
  ministry: Ministry;
  volunteers: Volunteer[];
  /** The services to plan, usually one month. */
  services: Service[];
  unavailability: Unavailability[];
  /** Previous months: only breaks ties in S2. */
  history?: History;
  /** Assignments the leader fixed (H6). They count towards limits and seats. */
  locked?: Assignment[];
}

/** One person-sized place: role `roleId` at service `serviceId`, number `index`. */
export interface Seat {
  serviceId: string;
  roleId: string;
  index: number;
}

export type Step = "locked" | "greedy" | "repair" | "improve";

export interface LockedProblem {
  assignment: Assignment;
  rules: HardRule[];
  /** Kept as the leader asked, or dropped because it can never be valid (H1, H2). */
  kept: boolean;
}

export interface Gap {
  seat: Seat;
  /** Why each person who serves in the role could not take the seat. */
  excluded: { volunteerId: string; rules: HardRule[] }[];
}

export interface Proposal {
  assignments: Assignment[];
  /** How each assignment was decided, in the same order as `assignments`. */
  steps: Step[];
  gaps: Gap[];
  lockedProblems: LockedProblem[];
  metrics: {
    seats: number;
    filled: number;
    /** Services each volunteer serves in this plan. */
    load: Record<string, number>;
    /** Planned services each volunteer could serve at (available + qualified). */
    capacity: Record<string, number>;
  };
}

const EPS = 1e-9;

/** Internal mutable state shared by the steps. */
interface State {
  input: ScheduleInput;
  byId: Map<string, Volunteer>;
  serviceById: Map<string, Service>;
  unavailable: Map<string, Set<string>>;
  capacity: Map<string, number>;
  historyLoad: Map<string, number>;
  roleOrder: Map<string, number>;
  /** Parallel arrays: chosen assignment and how it was decided. Replaced, not mutated, by repair. */
  chosen: Assignment[];
  steps: Step[];
}

export function buildSchedule(input: ScheduleInput): Proposal {
  const state = initState(input);
  const lockedProblems = applyLocks(state);
  const seats = allSeats(state);
  const open = openSeats(state, seats);

  const gaps = greedy(state, open);
  const stillOpen = repair(state, gaps);
  improve(state);

  return {
    assignments: state.chosen.map((a) => ({ ...a })),
    steps: [...state.steps],
    gaps: stillOpen.map((seat) => ({ seat, excluded: exclusions(state, seat) })),
    lockedProblems,
    metrics: {
      seats: seats.length,
      filled: seats.length - stillOpen.length,
      load: Object.fromEntries(input.volunteers.map((v) => [v.id, loadOf(state, v.id)])),
      capacity: Object.fromEntries(state.capacity),
    },
  };
}

// ── setup ────────────────────────────────────────────────────────────────

function initState(input: ScheduleInput): State {
  const volunteers = [...input.volunteers].sort((a, b) => cmp(a.id, b.id));
  const unavailable = new Map<string, Set<string>>();
  for (const u of input.unavailability) {
    if (!unavailable.has(u.volunteerId)) unavailable.set(u.volunteerId, new Set());
    unavailable.get(u.volunteerId)!.add(u.date);
  }
  const ministryRoles = new Set(input.ministry.roles.map((r) => r.id));
  const capacity = new Map<string, number>();
  for (const v of volunteers) {
    const serves = v.roleIds.some((r) => ministryRoles.has(r));
    const days = unavailable.get(v.id) ?? new Set();
    capacity.set(v.id, serves ? input.services.filter((s) => !days.has(s.date)).length : 0);
  }
  const historyLoad = new Map<string, number>();
  for (const a of input.history?.assignments ?? []) {
    historyLoad.set(a.volunteerId, (historyLoad.get(a.volunteerId) ?? 0) + 1);
  }
  return {
    input: { ...input, volunteers },
    byId: new Map(volunteers.map((v) => [v.id, v])),
    serviceById: new Map(input.services.map((s) => [s.id, s])),
    unavailable,
    capacity,
    historyLoad,
    roleOrder: new Map(input.ministry.roles.map((r, i) => [r.id, i])),
    chosen: [],
    steps: [],
  };
}

/** H6: locks go in first. Impossible ones (H1, H2) are dropped and reported. */
function applyLocks(state: State): LockedProblem[] {
  const problems: LockedProblem[] = [];
  for (const lock of state.input.locked ?? []) {
    const volunteer = state.byId.get(lock.volunteerId);
    const service = state.serviceById.get(lock.serviceId);
    if (!volunteer || !service) {
      problems.push({ assignment: lock, rules: ["not-qualified"], kept: false });
      continue;
    }
    const rules = violations(slotCheck(state, volunteer, { serviceId: lock.serviceId, roleId: lock.roleId, index: 0 }));
    const kept = !rules.includes("not-qualified") && !rules.includes("already-in-role");
    if (rules.length > 0) problems.push({ assignment: lock, rules, kept });
    if (kept) {
      state.chosen.push({ ...lock });
      state.steps.push("locked");
    }
  }
  return problems;
}

function allSeats(state: State): Seat[] {
  const seats: Seat[] = [];
  for (const service of sortedServices(state)) {
    for (const role of state.input.ministry.roles) {
      for (let index = 0; index < role.needed; index++) seats.push({ serviceId: service.id, roleId: role.id, index });
    }
  }
  return seats;
}

/** Seats not already taken by a lock. */
function openSeats(state: State, seats: Seat[]): Seat[] {
  return seats.filter((seat) => {
    const taken = state.chosen.filter((a) => a.serviceId === seat.serviceId && a.roleId === seat.roleId).length;
    return seat.index >= taken;
  });
}

// ── step 1: greedy, hardest seat first ──────────────────────────────────

function greedy(state: State, open: Seat[]): Seat[] {
  const remaining = [...open];
  const gaps: Seat[] = [];
  while (remaining.length > 0) {
    let best = -1;
    let bestCandidates: Volunteer[] = [];
    for (let i = 0; i < remaining.length; i++) {
      const candidates = feasible(state, remaining[i]!);
      if (
        best === -1 ||
        candidates.length < bestCandidates.length ||
        (candidates.length === bestCandidates.length && compareSeats(state, remaining[i]!, remaining[best]!) < 0)
      ) {
        best = i;
        bestCandidates = candidates;
      }
    }
    const [seat] = remaining.splice(best, 1);
    if (bestCandidates.length === 0) {
      gaps.push(seat!);
      continue;
    }
    const pick = fairest(state, bestCandidates);
    state.chosen.push({ serviceId: seat!.serviceId, roleId: seat!.roleId, volunteerId: pick.id });
    state.steps.push("greedy");
  }
  return gaps;
}

// ── step 2: repair gaps with short chains of moves ───────────────────────

/** How many people one repair may move. Small, so a repair stays explainable. */
export const REPAIR_DEPTH = 3;

/**
 * For a seat nobody can take, look for someone blocked only by their monthly
 * limit (H4) or by another role at that service (H5). Take them out of one
 * service, give them the seat, and refill what they left — recursively, up to
 * `REPAIR_DEPTH` people. A chain is applied only if every freed seat is
 * refilled, so a repair never uncovers a seat to cover another.
 */
function repair(state: State, gaps: Seat[]): Seat[] {
  const stillOpen: Seat[] = [];
  for (const seat of gaps) {
    const result = fillSeat(state, seat, REPAIR_DEPTH, new Set(), state.chosen, state.steps);
    if (result) {
      state.chosen = result.chosen;
      state.steps = result.steps;
    } else stillOpen.push(seat);
  }
  return stillOpen;
}

interface Plan {
  chosen: Assignment[];
  steps: Step[];
}

function fillSeat(
  state: State,
  seat: Seat,
  depth: number,
  moved: ReadonlySet<string>,
  chosen: Assignment[],
  steps: Step[],
): Plan | null {
  const direct = feasible(state, seat, chosen).filter((v) => !moved.has(v.id));
  if (direct.length > 0) {
    const pick = fairest(state, direct, chosen);
    return {
      chosen: [...chosen, { serviceId: seat.serviceId, roleId: seat.roleId, volunteerId: pick.id }],
      steps: [...steps, "repair"],
    };
  }
  if (depth === 0) return null;
  for (const v of state.input.volunteers) {
    if (moved.has(v.id)) continue;
    const rules = violations(slotCheck(state, v, seat, chosen));
    if (rules.length === 0 || rules.some((r) => r !== "monthly-limit" && r !== "other-role")) continue;
    // Services v could step out of: this one (H5) or any other (H4).
    const services = [...new Set(chosen.filter((a) => a.volunteerId === v.id).map((a) => a.serviceId))].sort();
    for (const serviceId of services) {
      const leaving = chosen.map((a, i) => i).filter((i) => chosen[i]!.volunteerId === v.id && chosen[i]!.serviceId === serviceId);
      if (leaving.some((i) => steps[i] === "locked")) continue;
      const keep = chosen.map((_, i) => i).filter((i) => !leaving.includes(i));
      let plan: Plan = { chosen: keep.map((i) => chosen[i]!), steps: keep.map((i) => steps[i]!) };
      if (violations(slotCheck(state, v, seat, plan.chosen)).length > 0) continue;
      plan = {
        chosen: [...plan.chosen, { serviceId: seat.serviceId, roleId: seat.roleId, volunteerId: v.id }],
        steps: [...plan.steps, "repair"],
      };
      const freed = leaving.map((i) => ({ serviceId: chosen[i]!.serviceId, roleId: chosen[i]!.roleId, index: 0 }));
      const next = new Set([...moved, v.id]);
      let ok: Plan | null = plan;
      for (const f of freed) {
        ok = fillSeat(state, f, depth - 1, next, ok.chosen, ok.steps);
        if (!ok) break;
      }
      if (ok) return ok;
    }
  }
  return null;
}

// ── step 3: improve fairness (S2) ───────────────────────────────────────

/**
 * Reassign single seats while that makes the rotation strictly fairer: the
 * list of shares sorted from highest to lowest gets lexicographically smaller.
 * Ends at a schedule where no single reassignment is fairer (tested).
 */
function improve(state: State): void {
  for (let round = 0; round < 1000; round++) {
    const move = bestMove(state);
    if (!move) return;
    state.chosen[move.index] = { ...state.chosen[move.index]!, volunteerId: move.to };
    state.steps[move.index] = "improve";
  }
}

/** The first strictly fairer single reassignment, in a stable order; or none. */
function bestMove(state: State): { index: number; to: string } | null {
  const current = shareVector(state, state.chosen);
  for (let i = 0; i < state.chosen.length; i++) {
    const a = state.chosen[i]!;
    if (state.steps[i] === "locked") continue;
    const without = state.chosen.filter((_, j) => j !== i);
    const seat = { serviceId: a.serviceId, roleId: a.roleId, index: 0 };
    for (const w of state.input.volunteers) {
      if (w.id === a.volunteerId) continue;
      if (violations(slotCheck(state, w, seat, without)).length > 0) continue;
      const next = [...without, { ...a, volunteerId: w.id }];
      if (compareVectors(shareVector(state, next), current) < 0) return { index: i, to: w.id };
    }
  }
  return null;
}

// ── shared helpers ───────────────────────────────────────────────────────

function slotCheck(state: State, volunteer: Volunteer, seat: Seat, assignments: readonly Assignment[] = state.chosen) {
  return {
    ministry: state.input.ministry,
    volunteer,
    serviceId: seat.serviceId,
    serviceDate: state.serviceById.get(seat.serviceId)?.date ?? "",
    roleId: seat.roleId,
    unavailableDays: state.unavailable.get(volunteer.id) ?? new Set<string>(),
    assignments,
  };
}

function feasible(state: State, seat: Seat, assignments: readonly Assignment[] = state.chosen): Volunteer[] {
  return state.input.volunteers.filter((v) => violations(slotCheck(state, v, seat, assignments)).length === 0);
}

function exclusions(state: State, seat: Seat): Gap["excluded"] {
  return state.input.volunteers
    .filter((v) => v.roleIds.includes(seat.roleId))
    .map((v) => ({ volunteerId: v.id, rules: violations(slotCheck(state, v, seat)) }))
    .filter((e) => e.rules.length > 0);
}

function loadOf(state: State, volunteerId: string, assignments: readonly Assignment[] = state.chosen): number {
  return new Set(assignments.filter((a) => a.volunteerId === volunteerId).map((a) => a.serviceId)).size;
}

/** Share of the services a person could serve that they do serve. */
function share(state: State, volunteerId: string, assignments: readonly Assignment[]): number {
  const cap = state.capacity.get(volunteerId) ?? 0;
  return cap === 0 ? 0 : loadOf(state, volunteerId, assignments) / cap;
}

function shareVector(state: State, assignments: readonly Assignment[]): number[] {
  return state.input.volunteers
    .filter((v) => (state.capacity.get(v.id) ?? 0) > 0)
    .map((v) => share(state, v.id, assignments))
    .sort((a, b) => b - a);
}

function compareVectors(a: number[], b: number[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const d = a[i]! - b[i]!;
    if (Math.abs(d) > EPS) return d;
  }
  return 0;
}

/**
 * S2: the candidate whose share would be lowest after taking the seat; then
 * fewer services this month; then fewer in previous months; then id.
 */
function fairest(state: State, candidates: Volunteer[], assignments: readonly Assignment[] = state.chosen): Volunteer {
  const key = (v: Volunteer) => {
    const load = loadOf(state, v.id, assignments);
    const cap = state.capacity.get(v.id) ?? 0;
    return [cap === 0 ? Infinity : (load + 1) / cap, load, state.historyLoad.get(v.id) ?? 0] as const;
  };
  return [...candidates].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    for (let i = 0; i < ka.length; i++) {
      const d = ka[i]! - kb[i]!;
      if (Math.abs(d) > EPS) return d;
    }
    return cmp(a.id, b.id);
  })[0]!;
}

function sortedServices(state: State): Service[] {
  return [...state.input.services].sort((a, b) => cmp(a.date, b.date) || cmp(a.time, b.time) || cmp(a.id, b.id));
}

function compareSeats(state: State, a: Seat, b: Seat): number {
  const sa = state.serviceById.get(a.serviceId)!;
  const sb = state.serviceById.get(b.serviceId)!;
  return (
    cmp(sa.date, sb.date) ||
    cmp(sa.time, sb.time) ||
    cmp(sa.id, sb.id) ||
    (state.roleOrder.get(a.roleId) ?? 0) - (state.roleOrder.get(b.roleId) ?? 0) ||
    a.index - b.index
  );
}

/** Code-point order: stable across machines and locales. */
function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
