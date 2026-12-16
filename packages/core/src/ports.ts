import type {
  Assignment,
  Day,
  History,
  Ministry,
  Proposal,
  ProposalRequest,
  Service,
  Unavailability,
  Volunteer,
} from "./types.ts";

/**
 * Where data comes from and goes to: church-ops for real use, a fake for
 * tests. Business rules and the schedule optimizer live behind this port, in
 * church-ops — this repository never decides who serves where.
 */
export interface DataSource {
  getMinistry(ministryId: string): Promise<Ministry>;
  getVolunteers(ministryId: string): Promise<Volunteer[]>;
  getServices(from: Day, to: Day): Promise<Service[]>;
  getUnavailability(from: Day, to: Day): Promise<Unavailability[]>;
  /** Assignments of services in the range, for one ministry. */
  getAssignments(ministryId: string, from: Day, to: Day): Promise<Assignment[]>;
  getHistory(ministryId: string, from: Day, to: Day): Promise<History>;
  /** Asks church-ops to build a schedule. Saves nothing. */
  proposeSchedule(request: ProposalRequest): Promise<Proposal>;
  saveUnavailability(entries: Unavailability[]): Promise<void>;
  /** Replaces the ministry's assignments of each service in `serviceIds`. */
  saveSchedule(ministryId: string, serviceIds: string[], assignments: Assignment[]): Promise<void>;
}
