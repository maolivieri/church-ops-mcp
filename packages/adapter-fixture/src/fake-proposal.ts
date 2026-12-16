import type { Assignment, Ministry, Proposal, ProposalRequest, Service, Unavailability, Volunteer } from "@church-ops-mcp/core";

/**
 * A stand-in for church-ops' schedule optimizer, so the MCP server can be
 * built and tested without church-ops running. **Deliberately naive**: it
 * rotates through the people who play each role and skips only those who are
 * away or already serving at that service. No monthly limits, no fair share,
 * no combinations, no repair. Never use it to judge a real schedule — church-ops
 * owns the rules (see docs/architecture.md).
 */
export function fakeProposal(input: {
  request: ProposalRequest;
  ministry: Ministry;
  volunteers: Volunteer[];
  services: Service[];
  unavailability: Unavailability[];
}): Proposal {
  const { request, ministry, volunteers, unavailability } = input;
  const services = [...input.services].sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1));
  const away = (id: string, date: string) => unavailability.some((u) => u.volunteerId === id && u.date === date);
  const people = [...volunteers].sort((a, b) => (a.id < b.id ? -1 : 1));
  const assignments: Assignment[] = (request.locked ?? []).map((a) => ({ ...a }));
  const gaps: Proposal["gaps"] = [];
  const next = new Map<string, number>();

  for (const service of services) {
    for (const role of ministry.roles) {
      const pool = people.filter((v) => v.roleIds.includes(role.id));
      let taken = assignments.filter((a) => a.serviceId === service.id && a.roleId === role.id).length;
      for (; taken < role.needed; taken++) {
        const serving = new Set(assignments.filter((a) => a.serviceId === service.id).map((a) => a.volunteerId));
        const start = next.get(role.id) ?? 0;
        const order = pool.map((_, i) => pool[(start + i) % pool.length]!);
        const pick = order.find((v) => !away(v.id, service.date) && !serving.has(v.id));
        if (!pick) {
          gaps.push({
            serviceId: service.id,
            roleId: role.id,
            excluded: pool.map((v) => ({
              volunteerId: v.id,
              reasons: [away(v.id, service.date) ? "unavailable" : "already-serving"],
            })),
          });
          break;
        }
        assignments.push({ serviceId: service.id, roleId: role.id, volunteerId: pick.id });
        next.set(role.id, (pool.indexOf(pick) + 1) % pool.length);
      }
    }
  }

  const load: Record<string, number> = {};
  const capacity: Record<string, number> = {};
  for (const v of people) {
    load[v.id] = new Set(assignments.filter((a) => a.volunteerId === v.id).map((a) => a.serviceId)).size;
    capacity[v.id] = services.filter((s) => !away(v.id, s.date)).length;
  }
  return { ministryId: ministry.id, month: request.month, assignments, gaps, lockedProblems: [], load, capacity };
}
