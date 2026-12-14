import type { Assignment, Ministry, Service, Volunteer } from "../src/index.ts";

export const band: Ministry = {
  id: "worship",
  name: "Louvor",
  roles: [
    { id: "vocals", name: "Vocal", needed: 2 },
    { id: "keys", name: "Teclado", needed: 1 },
    { id: "drums", name: "Bateria", needed: 1 },
  ],
  monthlyLimit: 2,
  allowedCombos: [["vocals", "keys"]],
};

export const person = (name: string, roleIds: string[], monthlyLimit?: number): Volunteer => ({
  id: name.toLowerCase(),
  name,
  roleIds,
  ...(monthlyLimit === undefined ? {} : { monthlyLimit }),
});

export const sunday = (date: string): Service => ({ id: date, title: "Culto", date, time: "10:00" });

export const january = ["2027-01-03", "2027-01-10", "2027-01-17", "2027-01-24", "2027-01-31"].map(sunday);

export const who = (assignments: Assignment[], serviceId: string, roleId: string) =>
  assignments
    .filter((a) => a.serviceId === serviceId && a.roleId === roleId)
    .map((a) => a.volunteerId)
    .sort();
