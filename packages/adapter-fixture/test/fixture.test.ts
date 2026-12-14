import { describe, expect, it } from "vitest";
import { buildSchedule, violations } from "@church-ops-mcp/core";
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

  it("plans January for the whole ministry without breaking a rule", async () => {
    const source = new FixtureSource();
    const ministry = await source.getMinistry("worship");
    const volunteers = await source.getVolunteers("worship");
    const services = await source.getServices("2027-01-01", "2027-01-31");
    const unavailability = await source.getUnavailability("2027-01-01", "2027-01-31");
    const history = await source.getHistory("worship", "2026-10-01", "2026-12-31");
    const p = buildSchedule({ ministry, volunteers, services, unavailability, history });

    for (const a of p.assignments) {
      const volunteer = volunteers.find((v) => v.id === a.volunteerId)!;
      const service = services.find((s) => s.id === a.serviceId)!;
      const days = new Set(unavailability.filter((u) => u.volunteerId === volunteer.id).map((u) => u.date));
      const others = p.assignments.filter((x) => x !== a);
      expect(
        violations({ ministry, volunteer, serviceId: a.serviceId, serviceDate: service.date, roleId: a.roleId, unavailableDays: days, assignments: others }),
      ).toEqual([]);
    }
    expect(p.metrics.seats).toBe(35);
    expect(p.metrics.filled).toBeGreaterThanOrEqual(33);
  });
});
