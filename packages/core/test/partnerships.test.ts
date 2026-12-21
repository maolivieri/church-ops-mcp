import { describe, expect, it } from "vitest";
import { type Assignment, type AttendanceRecord, type Service, type Volunteer, partnerships } from "../src/index.ts";

const volunteers: Volunteer[] = ["jim", "pam", "ryan", "kevin", "creed"].map((id) => ({
  id,
  name: id[0]!.toUpperCase() + id.slice(1),
  roleIds: ["vocals"],
}));
const range = { from: "2027-01-01", to: "2027-01-31" };
const services: Service[] = ["2027-01-03", "2027-01-10", "2027-01-17", "2027-02-07", "2026-12-27"].map((date) => ({
  id: date,
  title: "Culto",
  date,
  time: "19:00",
}));
const at = (serviceId: string, ...ids: string[]): Assignment[] =>
  ids.map((volunteerId) => ({ serviceId, roleId: "vocals", volunteerId }));
const history = (assignments: Assignment[], attendance: AttendanceRecord[] = []) => ({ services, assignments, attendance });
const pair = (p: { a: { name: string }; b: { name: string } }) => `${p.a.name}+${p.b.name}`;

describe("partnerships", () => {
  it("counts the services each pair served at together, most first", () => {
    const h = history([
      ...at("2027-01-03", "jim", "pam", "ryan"),
      ...at("2027-01-10", "jim", "pam"),
      ...at("2027-01-17", "jim", "pam", "ryan"),
    ]);
    const { together } = partnerships(volunteers, h, range);
    expect(together.map((p) => [pair(p), p.count])).toEqual([
      ["Jim+Pam", 3],
      ["Jim+Ryan", 2],
      ["Pam+Ryan", 2],
    ]);
  });

  it("counts a service once when someone plays two roles in it", () => {
    const h = history([...at("2027-01-03", "jim", "pam"), { serviceId: "2027-01-03", roleId: "guitar", volunteerId: "jim" }]);
    expect(partnerships(volunteers, h, range).together).toMatchObject([{ count: 1 }]);
  });

  it("gives no point for a service where one of them was scheduled but did not come", () => {
    const h = history(
      [...at("2027-01-03", "jim", "pam"), ...at("2027-01-10", "jim", "pam")],
      [{ serviceId: "2027-01-10", volunteerId: "pam", status: "absent" }],
    );
    expect(partnerships(volunteers, h, range).together).toMatchObject([{ count: 1 }]);
  });

  it("without attendance records, being scheduled counts; present counts too", () => {
    const h = history(at("2027-01-03", "jim", "pam"), [{ serviceId: "2027-01-03", volunteerId: "jim", status: "present" }]);
    expect(partnerships(volunteers, h, range).together).toMatchObject([{ count: 1 }]);
  });

  it("lists as never together two people scheduled in the period who never shared a service", () => {
    const h = history([...at("2027-01-03", "jim", "pam"), ...at("2027-01-10", "ryan")]);
    const { never } = partnerships(volunteers, h, range);
    expect(never.map(pair)).toEqual(["Jim+Ryan", "Pam+Ryan"]);
  });

  it("leaves out people not scheduled in the period, and services outside it", () => {
    const h = history([...at("2027-01-03", "jim", "pam"), ...at("2027-02-07", "kevin", "jim"), ...at("2026-12-27", "creed", "jim")]);
    const result = partnerships(volunteers, h, range);
    expect(result.never).toEqual([]);
    expect(result.together.map(pair)).toEqual(["Jim+Pam"]);
  });

  it("ties on count break by name; never-together is alphabetical", () => {
    const h = history([...at("2027-01-03", "ryan", "kevin"), ...at("2027-01-10", "pam", "jim"), ...at("2027-01-17", "creed")]);
    const result = partnerships(volunteers, h, range);
    expect(result.together.map(pair)).toEqual(["Jim+Pam", "Kevin+Ryan"]);
    expect(result.never.map(pair)).toEqual(["Creed+Jim", "Creed+Kevin", "Creed+Pam", "Creed+Ryan", "Jim+Kevin", "Jim+Ryan", "Kevin+Pam", "Pam+Ryan"]);
  });

  it("for one volunteer returns only their pairs, with them first", () => {
    const h = history([...at("2027-01-03", "jim", "ryan"), ...at("2027-01-10", "pam", "jim"), ...at("2027-01-17", "kevin", "creed")]);
    const result = partnerships(volunteers, h, range, "ryan");
    expect(result.together.map(pair)).toEqual(["Ryan+Jim"]);
    expect(result.never.map(pair)).toEqual(["Ryan+Creed", "Ryan+Kevin", "Ryan+Pam"]);
  });

  it("answers empty, not an error, with no services or fewer than two people", () => {
    expect(partnerships(volunteers, history([]), range)).toEqual({ together: [], never: [] });
    expect(partnerships(volunteers, history(at("2027-01-03", "jim")), range)).toEqual({ together: [], never: [] });
  });

  it("is an error to ask about someone who is not in the ministry", () => {
    expect(() => partnerships(volunteers, history([]), range, "dwight")).toThrow(/dwight/);
  });
});
