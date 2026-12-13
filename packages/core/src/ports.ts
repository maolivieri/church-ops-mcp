import type { Assignment, History, Ministry, Service, Unavailability, Volunteer, Day } from "./types.ts";

/**
 * Where data comes from and goes to. Adapters implement it (the fixture for
 * demos and tests, church-ops for real use); the core never does I/O itself.
 */
export interface DataSource {
  getMinistry(ministryId: string): Promise<Ministry>;
  getVolunteers(ministryId: string): Promise<Volunteer[]>;
  getServices(from: Day, to: Day): Promise<Service[]>;
  getUnavailability(from: Day, to: Day): Promise<Unavailability[]>;
  /** Assignments of services in the range, for one ministry. */
  getAssignments(ministryId: string, from: Day, to: Day): Promise<Assignment[]>;
  getHistory(ministryId: string, from: Day, to: Day): Promise<History>;
  saveUnavailability(entries: Unavailability[]): Promise<void>;
  /** Replaces the ministry's assignments of each service in `assignments`. */
  saveSchedule(ministryId: string, serviceIds: string[], assignments: Assignment[]): Promise<void>;
}
