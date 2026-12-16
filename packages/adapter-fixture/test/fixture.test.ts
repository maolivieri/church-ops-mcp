import { describe, expect, it } from "vitest";
import { FixtureSource, VOLUNTEERS, generate, sundaysOf } from "../src/index.ts";

describe("fixture church", () => {
  it("is reproducible: the same seed gives the same church", () => {
    expect(generate({ seed: 7 })).toEqual(generate({ seed: 7 }));
    expect(generate({ seed: 7 })).not.toEqual(generate({ seed: 8 }));
  });

  it("has one service every Sunday, on the right calendar days", () => {
    expect(sundaysOf("2027-01")).toEqual(["2027-01-03", "2027-01-10", "2027-01-17", "2027-01-24", "2027-01-31"]);
    expect(generate().services.filter((s) => s.date.startsWith("2027-01"))).toHaveLength(5);
  });

  it("can schedule the planned month by hand, with seats left open, without changing history", () => {
    const plain = generate();
    const planned = generate({ scheduledMonth: true });
    const inMonth = planned.assignments.filter((a) => a.serviceId.startsWith("2027-01"));
    expect(plain.assignments.some((a) => a.serviceId.startsWith("2027-01"))).toBe(false);
    expect(planned.assignments.filter((a) => !a.serviceId.startsWith("2027-01"))).toEqual(plain.assignments);
    expect(inMonth.length).toBeGreaterThan(0);
    expect(inMonth.some((a) => a.serviceId === "2027-01-03" && a.roleId === "bass")).toBe(false);
    expect(inMonth.some((a) => a.serviceId === "2027-01-31" && a.roleId === "drums")).toBe(false);
    for (const a of inMonth) {
      expect(VOLUNTEERS.find((v) => v.id === a.volunteerId)!.roleIds).toContain(a.roleId);
    }
  });

  it("uses only fictitious first names", () => {
    for (const v of VOLUNTEERS) expect(v.name).toMatch(/^[A-Z][a-z]+$/);
  });

  it("has history that a real leader could have made: everyone in a role they play", () => {
    const data = generate();
    for (const a of data.assignments) {
      expect(VOLUNTEERS.find((v) => v.id === a.volunteerId)!.roleIds).toContain(a.roleId);
    }
    expect(data.assignments.every((a) => data.historyMonths.some((m) => a.serviceId.startsWith(m)))).toBe(true);
    expect(data.attendance.some((r) => r.status === "absent")).toBe(true);
  });

  it("history has habits for the analyses to find: Jim and Pam together often", () => {
    const data = generate();
    const services = (id: string) => new Set(data.assignments.filter((a) => a.volunteerId === id).map((a) => a.serviceId));
    const jim = services("jim");
    const together = [...services("pam")].filter((s) => jim.has(s)).length;
    expect(together / jim.size).toBeGreaterThan(0.5);
  });

  it("saves through the DataSource port and reads back", async () => {
    const source = new FixtureSource();
    await source.saveUnavailability([{ volunteerId: "jim", date: "2027-01-17" }]);
    expect(await source.getUnavailability("2027-01-17", "2027-01-17")).toContainEqual({
      volunteerId: "jim",
      date: "2027-01-17",
    });
    await source.saveSchedule("worship", ["2027-01-03"], [
      { serviceId: "2027-01-03", roleId: "drums", volunteerId: "kevin" },
    ]);
    expect(await source.getAssignments("worship", "2027-01-03", "2027-01-03")).toEqual([
      { serviceId: "2027-01-03", roleId: "drums", volunteerId: "kevin" },
    ]);
  });

  it("answers a schedule proposal without saving it (fake optimizer)", async () => {
    const source = new FixtureSource();
    const p = await source.proposeSchedule({
      ministryId: "worship",
      month: "2027-01",
      locked: [{ serviceId: "2027-01-10", roleId: "drums", volunteerId: "kevin" }],
      extraUnavailability: [{ volunteerId: "jim", date: "2027-01-17" }],
    });
    expect(p.assignments).toContainEqual({ serviceId: "2027-01-10", roleId: "drums", volunteerId: "kevin" });
    expect(p.assignments.filter((a) => a.serviceId === "2027-01-17").map((a) => a.volunteerId)).not.toContain("jim");
    expect(p.assignments.length + p.gaps.length).toBeGreaterThan(0);
    expect(await source.getAssignments("worship", "2027-01-01", "2027-01-31")).toEqual([]);
    expect(await source.getUnavailability("2027-01-17", "2027-01-17")).not.toContainEqual(
      expect.objectContaining({ volunteerId: "jim" }),
    );
  });
  it("asks only for real days of the month (no February 31st)", async () => {
    const source = new FixtureSource();
    const asked: string[] = [];
    const getServices = source.getServices.bind(source);
    source.getServices = async (from, to) => {
      asked.push(from, to);
      return getServices(from, to);
    };
    await source.proposeSchedule({ ministryId: "worship", month: "2027-02" });
    expect(asked).toEqual(["2027-02-01", "2027-02-28"]);
  });
});
