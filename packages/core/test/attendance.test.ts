import { describe, expect, it } from "vitest";
import { buildAttendanceReport } from "../src/attendance.ts";
import { daysBetween, isCalendarDay } from "../src/calendar.ts";

const volunteers = [
  { id: "jim", name: "Jim", roleIds: ["vocal"] },
  { id: "pam", name: "Pam", roleIds: ["vocal"] },
  { id: "creed", name: "Creed", roleIds: ["vocal"] },
];
const services = [
  { id: "s1", title: "Culto", date: "2027-01-03", time: "19:00" },
  { id: "s2", title: "Culto", date: "2027-01-10", time: "19:00" },
  { id: "s3", title: "Culto", date: "2027-01-17", time: "19:00" },
  { id: "s4", title: "Culto", date: "2027-02-07", time: "19:00" },
];
const base = { volunteers, services, assignments: [], attendance: [], unavailability: [], from: "2027-01-01", to: "2027-01-31" };
const row = (rows: ReturnType<typeof buildAttendanceReport>, id: string) => rows.find((r) => r.id === id)!;

describe("buildAttendanceReport", () => {
  it("shows everyone with zeros when nothing happened", () => {
    expect(buildAttendanceReport(base).map((r) => [r.scheduled, r.served, r.absent, r.pending, r.declaredAbsences])).toEqual([
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
    ]);
  });

  it("Jim missed 2 services and declared 1 absence, kept apart", () => {
    const rows = buildAttendanceReport({
      ...base,
      assignments: [
        { serviceId: "s1", roleId: "vocal", volunteerId: "jim" },
        { serviceId: "s2", roleId: "vocal", volunteerId: "jim" },
        { serviceId: "s3", roleId: "vocal", volunteerId: "jim" },
      ],
      attendance: [
        { serviceId: "s1", volunteerId: "jim", status: "absent" },
        { serviceId: "s2", volunteerId: "jim", status: "absent" },
        { serviceId: "s3", volunteerId: "jim", status: "present" },
      ],
      unavailability: [{ volunteerId: "jim", date: "2027-01-24" }],
    });
    expect(row(rows, "jim")).toMatchObject({ scheduled: 3, served: 1, absent: 2, pending: 0, declaredAbsences: 1 });
  });

  it("counts one scheduling per service even with two roles", () => {
    const rows = buildAttendanceReport({
      ...base,
      assignments: [
        { serviceId: "s1", roleId: "vocal", volunteerId: "pam" },
        { serviceId: "s1", roleId: "acoustic", volunteerId: "pam" },
      ],
      attendance: [{ serviceId: "s1", volunteerId: "pam", status: "present" }],
    });
    expect(row(rows, "pam")).toMatchObject({ scheduled: 1, served: 1 });
  });

  it("puts scheduled people with no attendance record in pending", () => {
    const rows = buildAttendanceReport({ ...base, assignments: [{ serviceId: "s3", roleId: "vocal", volunteerId: "pam" }] });
    expect(row(rows, "pam")).toMatchObject({ scheduled: 1, served: 0, absent: 0, pending: 1 });
  });

  it("counts declared absences with or without a scheduling, once per day", () => {
    const rows = buildAttendanceReport({
      ...base,
      unavailability: [
        { volunteerId: "creed", date: "2027-01-05" },
        { volunteerId: "creed", date: "2027-01-05", note: "again" },
        { volunteerId: "creed", date: "2027-01-10" },
      ],
    });
    expect(row(rows, "creed")).toMatchObject({ scheduled: 0, absent: 0, declaredAbsences: 2 });
  });

  it("ignores services and absences outside the period, ends included", () => {
    const rows = buildAttendanceReport({
      ...base,
      from: "2027-01-10",
      to: "2027-01-17",
      assignments: [
        { serviceId: "s1", roleId: "vocal", volunteerId: "jim" },
        { serviceId: "s2", roleId: "vocal", volunteerId: "jim" },
        { serviceId: "s3", roleId: "vocal", volunteerId: "jim" },
        { serviceId: "s4", roleId: "vocal", volunteerId: "jim" },
      ],
      unavailability: [
        { volunteerId: "jim", date: "2027-01-09" },
        { volunteerId: "jim", date: "2027-01-10" },
        { volunteerId: "jim", date: "2027-01-17" },
        { volunteerId: "jim", date: "2027-01-18" },
      ],
    });
    expect(row(rows, "jim")).toMatchObject({ scheduled: 2, pending: 2, declaredAbsences: 2 });
  });

  it("orders by faltas, then declared absences, then name, then id", () => {
    const rows = buildAttendanceReport({
      ...base,
      volunteers: [...volunteers, { id: "pam2", name: "Pam", roleIds: [] }],
      assignments: [{ serviceId: "s1", roleId: "vocal", volunteerId: "creed" }],
      attendance: [{ serviceId: "s1", volunteerId: "creed", status: "absent" }],
      unavailability: [{ volunteerId: "pam2", date: "2027-01-05" }],
    });
    expect(rows.map((r) => r.id)).toEqual(["creed", "pam2", "jim", "pam"]);
  });
});

describe("calendar helpers", () => {
  it("validates real days", () => {
    expect(isCalendarDay("2028-02-29")).toBe(true);
    expect(isCalendarDay("2027-02-29")).toBe(false);
    expect(isCalendarDay("2027-1-1")).toBe(false);
  });

  it("counts days between, across months and leap years", () => {
    expect(daysBetween("2027-01-01", "2027-01-31")).toBe(30);
    expect(daysBetween("2028-01-01", "2028-12-31")).toBe(365);
    expect(daysBetween("2027-01-01", "2028-01-01")).toBe(365);
    expect(daysBetween("2027-03-01", "2027-02-28")).toBe(-1);
  });
});
