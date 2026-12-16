/**
 * Domain types. Ids are strings so any backend (church-ops, the fixture, a
 * spreadsheet) can be adapted without the core knowing where data came from.
 */

/** A local calendar day, `YYYY-MM-DD`. Never converted through `Date`. */
export type Day = string;
/** A local wall-clock time, `HH:MM`. */
export type Time = string;
/** A month, `YYYY-MM`. */
export type Month = string;

export interface Role {
  id: string;
  name: string;
  /** People each service needs in this role. */
  needed: number;
}

export interface Ministry {
  id: string;
  name: string;
  /** In the order a leader reads them (vocals first, then instruments…). */
  roles: Role[];
  /** Default maximum services per volunteer per month (a church-ops rule). */
  monthlyLimit: number;
  /**
   * Role pairs one person may hold at the same service, e.g. vocals +
   * acoustic guitar. Data from church-ops, shown to leaders; never enforced here.
   */
  allowedCombos: [string, string][];
}

export interface Volunteer {
  id: string;
  /** First name only: the core never needs more about a person. */
  name: string;
  roleIds: string[];
  /** Overrides the ministry's `monthlyLimit` for this person. */
  monthlyLimit?: number;
}

export interface Service {
  id: string;
  title: string;
  date: Day;
  time: Time;
}

/** A day a volunteer said in advance they cannot serve ("ausência"). */
export interface Unavailability {
  volunteerId: string;
  date: Day;
  note?: string;
}

/** One person in one role at one service. */
export interface Assignment {
  serviceId: string;
  roleId: string;
  volunteerId: string;
}

/**
 * Whether someone who was scheduled actually served. Absent ("falta") is not
 * the same as unavailable ("ausência"): it is known only after the service.
 */
export interface AttendanceRecord {
  serviceId: string;
  volunteerId: string;
  status: "present" | "absent";
}

/** Past services and who served at them. */
export interface History {
  services: Service[];
  assignments: Assignment[];
  attendance: AttendanceRecord[];
}

/**
 * A request for a schedule proposal. The schedule itself is built by
 * church-ops, where the rules live; this server only asks and explains.
 */
export interface ProposalRequest {
  ministryId: string;
  month: Month;
  /** Assignments the leader wants kept as they are. */
  locked?: Assignment[];
  /** "What if" absences, not saved: "and if Jim travels on the 17th?" */
  extraUnavailability?: Unavailability[];
}

/**
 * What church-ops answers. Provisional: the final shape comes with the
 * church-ops API ticket and its OpenAPI document.
 */
export interface Proposal {
  ministryId: string;
  month: Month;
  assignments: Assignment[];
  /** Seats nobody could take, with why each person who plays the role could not. */
  gaps: {
    serviceId: string;
    roleId: string;
    excluded: { volunteerId: string; reasons: string[] }[];
  }[];
  /** Locks that break a rule: kept with a warning, or dropped if never valid. */
  lockedProblems: { assignment: Assignment; reasons: string[]; kept: boolean }[];
  /** Services each volunteer serves in the proposal / could serve at. */
  load: Record<string, number>;
  capacity: Record<string, number>;
}
