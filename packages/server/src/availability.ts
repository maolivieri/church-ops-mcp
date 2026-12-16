import type { Assignment, Ministry, Month, Service, Unavailability, Volunteer } from "@church-ops-mcp/core";

export interface AvailabilityPerson {
  id: string;
  name: string;
  /** Informative: already scheduled at this service (any role). Never removes them from the list. */
  assigned?: true;
  /** The absence note, only for `unavailable`. */
  note?: string;
}

export interface AvailabilityRole {
  roleId: string;
  role: string;
  available: AvailabilityPerson[];
  unavailable: AvailabilityPerson[];
}

export interface AvailabilityService {
  id: string;
  title: string;
  date: string;
  time: string;
  roles: AvailabilityRole[];
}

export interface AvailabilityView {
  ministry: { id: string; name: string };
  month: Month;
  services: AvailabilityService[];
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Per service and role: who plays it and is free that day, and who plays it
 * but declared an absence. Lays out what church-ops returned; suggests no one.
 * Throws a clear message for an unknown `role` or `volunteer` filter.
 */
export function buildAvailability(input: {
  ministry: Ministry;
  month: Month;
  services: Service[];
  volunteers: Volunteer[];
  unavailability: Unavailability[];
  assignments: Assignment[];
  role?: string;
  volunteer?: string;
}): AvailabilityView {
  const { ministry, month } = input;
  if (input.role !== undefined && !ministry.roles.some((r) => r.id === input.role)) {
    throw new Error(`Role "${input.role}" does not exist in ministry "${ministry.id}"`);
  }
  if (input.volunteer !== undefined && !input.volunteers.some((v) => v.id === input.volunteer)) {
    throw new Error(`Volunteer "${input.volunteer}" does not exist in ministry "${ministry.id}"`);
  }
  const roles = ministry.roles.filter((r) => input.role === undefined || r.id === input.role);
  const services = [...input.services]
    .filter((s) => s.date.startsWith(`${month}-`))
    .sort((a, b) => byText(a.date + a.time + a.id, b.date + b.time + b.id));

  return {
    ministry: { id: ministry.id, name: ministry.name },
    month,
    services: services.map((service) => {
      const scheduled = new Set(
        input.assignments.filter((a) => a.serviceId === service.id).map((a) => a.volunteerId),
      );
      const absences = new Map<string, Unavailability>();
      for (const u of input.unavailability) {
        if (u.date === service.date && !absences.has(u.volunteerId)) absences.set(u.volunteerId, u);
      }
      return {
        id: service.id,
        title: service.title,
        date: service.date,
        time: service.time,
        roles: roles.map((role) => {
          const available: AvailabilityPerson[] = [];
          const unavailable: AvailabilityPerson[] = [];
          const players = input.volunteers
            .filter((v) => v.roleIds.includes(role.id) && (input.volunteer === undefined || v.id === input.volunteer))
            .sort((a, b) => byText(a.name, b.name) || byText(a.id, b.id));
          for (const v of players) {
            const person: AvailabilityPerson = { id: v.id, name: v.name };
            if (scheduled.has(v.id)) person.assigned = true;
            const absence = absences.get(v.id);
            if (absence) {
              if (absence.note) person.note = absence.note;
              unavailable.push(person);
            } else {
              available.push(person);
            }
          }
          return { roleId: role.id, role: role.name, available, unavailable };
        }),
      };
    }),
  };
}
