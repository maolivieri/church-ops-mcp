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
  /** Default maximum services per volunteer per month (H4). */
  monthlyLimit: number;
  /**
   * Role pairs one person may hold at the same service (H5), e.g. vocals +
   * acoustic guitar. Order inside a pair does not matter.
   */
  allowedCombos: [string, string][];
}

export interface Volunteer {
  id: string;
  /** First name only: the core never needs more about a person. */
  name: string;
  roleIds: string[];
  /** Overrides the ministry's `monthlyLimit` for this person (H4). */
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
