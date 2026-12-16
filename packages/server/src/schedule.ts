import type { Assignment, Ministry, Month, Service, Volunteer } from "@church-ops-mcp/core";

export interface PersonView {
  id: string;
  name: string;
}

export interface RoleSlotView {
  roleId: string;
  role: string;
  needed: number;
  assigned: PersonView[];
  /** Empty seats: `needed` minus who is assigned, never below zero. */
  open: number;
}

export interface ServiceView {
  id: string;
  title: string;
  date: string;
  time: string;
  roles: RoleSlotView[];
}

export interface ScheduleView {
  ministry: PersonView;
  month: Month;
  services: ServiceView[];
}

export interface RosterView {
  ministry: PersonView;
  roles: { id: string; name: string; needed: number; volunteers: PersonView[] }[];
}

export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

const isLeapYear = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

/** First and last day of a month, as text (never through `Date`). */
export function monthRange(month: Month): { from: string; to: string } {
  const year = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  const days = m === 2 ? (isLeapYear(year) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31;
  return { from: `${month}-01`, to: `${month}-${String(days).padStart(2, "0")}` };
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Lays out what church-ops returned as a table. Decides nothing. */
export function buildSchedule(input: {
  ministry: Ministry;
  month: Month;
  services: Service[];
  assignments: Assignment[];
  volunteers: Volunteer[];
}): ScheduleView {
  const { ministry, month } = input;
  const names = new Map(input.volunteers.map((v) => [v.id, v.name]));
  const services = [...input.services]
    .filter((s) => s.date.startsWith(`${month}-`))
    .sort((a, b) => byText(a.date + a.time + a.id, b.date + b.time + b.id));
  return {
    ministry: { id: ministry.id, name: ministry.name },
    month,
    services: services.map((service) => ({
      id: service.id,
      title: service.title,
      date: service.date,
      time: service.time,
      roles: ministry.roles.map((role) => {
        const assigned = input.assignments
          .filter((a) => a.serviceId === service.id && a.roleId === role.id)
          .map((a) => ({ id: a.volunteerId, name: names.get(a.volunteerId) ?? a.volunteerId }))
          .sort((a, b) => byText(a.name, b.name) || byText(a.id, b.id));
        return {
          roleId: role.id,
          role: role.name,
          needed: role.needed,
          assigned,
          open: Math.max(0, role.needed - assigned.length),
        };
      }),
    })),
  };
}

/** Who plays what, from the data church-ops returned. */
export function buildRoster(ministry: Ministry, volunteers: Volunteer[]): RosterView {
  return {
    ministry: { id: ministry.id, name: ministry.name },
    roles: ministry.roles.map((role) => ({
      id: role.id,
      name: role.name,
      needed: role.needed,
      volunteers: volunteers
        .filter((v) => v.roleIds.includes(role.id))
        .map((v) => ({ id: v.id, name: v.name }))
        .sort((a, b) => byText(a.name, b.name) || byText(a.id, b.id)),
    })),
  };
}
