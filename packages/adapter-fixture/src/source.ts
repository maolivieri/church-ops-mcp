import {
  type Assignment,
  type DataSource,
  type Day,
  type History,
  type Ministry,
  type Proposal,
  type ProposalRequest,
  type Unavailability,
  type Volunteer,
  monthRange,
} from "@church-ops-mcp/core";
import { type FixtureData, type FixtureOptions, generate } from "./church.ts";
import { fakeProposal } from "./fake-proposal.ts";

const inRange = (day: Day, from: Day, to: Day) => day >= from && day <= to;

/**
 * A fake church-ops for tests and development: in-memory, over generated data.
 * Saves change only this instance. `proposeSchedule` is a stand-in — the real
 * optimizer and its rules live in church-ops.
 */
export class FixtureSource implements DataSource {
  readonly data: FixtureData;

  constructor(options: FixtureOptions = {}) {
    this.data = generate(options);
  }

  async getMinistry(ministryId: string): Promise<Ministry> {
    if (ministryId !== this.data.ministry.id) throw new Error(`Unknown ministry: ${ministryId}`);
    return structuredClone(this.data.ministry);
  }

  async getVolunteers(ministryId: string): Promise<Volunteer[]> {
    const roles = new Set((await this.getMinistry(ministryId)).roles.map((r) => r.id));
    return structuredClone(this.data.volunteers.filter((v) => v.roleIds.some((r) => roles.has(r))));
  }

  async getServices(from: Day, to: Day) {
    return structuredClone(this.data.services.filter((s) => inRange(s.date, from, to)));
  }

  async getUnavailability(from: Day, to: Day) {
    return structuredClone(this.data.unavailability.filter((u) => inRange(u.date, from, to)));
  }

  async getAssignments(ministryId: string, from: Day, to: Day): Promise<Assignment[]> {
    await this.getMinistry(ministryId);
    const ids = new Set((await this.getServices(from, to)).map((s) => s.id));
    return structuredClone(this.data.assignments.filter((a) => ids.has(a.serviceId)));
  }

  async getHistory(ministryId: string, from: Day, to: Day): Promise<History> {
    const services = await this.getServices(from, to);
    const ids = new Set(services.map((s) => s.id));
    return {
      services,
      assignments: await this.getAssignments(ministryId, from, to),
      attendance: structuredClone(this.data.attendance.filter((a) => ids.has(a.serviceId))),
    };
  }

  async proposeSchedule(request: ProposalRequest): Promise<Proposal> {
    const ministry = await this.getMinistry(request.ministryId);
    const { from, to } = monthRange(request.month);
    return fakeProposal({
      request,
      ministry,
      volunteers: await this.getVolunteers(request.ministryId),
      services: await this.getServices(from, to),
      unavailability: [...(await this.getUnavailability(from, to)), ...(request.extraUnavailability ?? [])],
    });
  }

  async saveUnavailability(entries: Unavailability[]): Promise<void> {
    for (const e of entries) {
      const exists = this.data.unavailability.some((u) => u.volunteerId === e.volunteerId && u.date === e.date);
      if (!exists) this.data.unavailability.push({ ...e });
    }
  }

  async saveSchedule(ministryId: string, serviceIds: string[], assignments: Assignment[]): Promise<void> {
    await this.getMinistry(ministryId);
    const replaced = new Set(serviceIds);
    this.data.assignments = [
      ...this.data.assignments.filter((a) => !replaced.has(a.serviceId)),
      ...assignments.filter((a) => replaced.has(a.serviceId)).map((a) => ({ ...a })),
    ];
  }
}
