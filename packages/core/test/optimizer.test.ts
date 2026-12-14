import { describe, expect, it } from "vitest";
import { buildSchedule } from "../src/index.ts";
import { band, january, person, sunday, who } from "./helpers.ts";

const team = [
  person("Pam", ["vocals", "keys"]),
  person("Angela", ["vocals"]),
  person("Erin", ["vocals"]),
  person("Kelly", ["vocals"]),
  person("Michael", ["vocals"]),
  person("Oscar", ["keys"]),
  person("Darryl", ["keys"]),
  person("Kevin", ["drums"], 3),
  person("Dwight", ["drums"], 3),
];

describe("buildSchedule", () => {
  it("fills every seat of the month when the team is big enough", () => {
    const p = buildSchedule({ ministry: band, volunteers: team, services: january, unavailability: [] });
    expect(p.gaps).toEqual([]);
    expect(p.metrics).toMatchObject({ seats: 20, filled: 20 });
  });

  it("never schedules Jim on the day he travels", () => {
    const jim = person("Jim", ["drums"], 5);
    const p = buildSchedule({
      ministry: band,
      volunteers: [...team, jim],
      services: january,
      unavailability: [{ volunteerId: "jim", date: "2027-01-17" }],
    });
    expect(p.assignments.filter((a) => a.volunteerId === "jim").map((a) => a.serviceId)).not.toContain("2027-01-17");
  });

  it("spreads the drums evenly between two drummers", () => {
    const p = buildSchedule({ ministry: band, volunteers: team, services: january.slice(0, 4), unavailability: [] });
    expect(p.metrics.load["kevin"]).toBe(2);
    expect(p.metrics.load["dwight"]).toBe(2);
  });

  it("gives more services to whoever is available more (fair share, not equal count)", () => {
    // Dwight travels three of the five Sundays: Kevin should carry the rest.
    const p = buildSchedule({
      ministry: band,
      volunteers: team,
      services: january,
      unavailability: ["2027-01-03", "2027-01-10", "2027-01-17"].map((date) => ({ volunteerId: "dwight", date })),
    });
    expect(p.metrics.capacity).toMatchObject({ kevin: 5, dwight: 2 });
    expect(p.metrics.load["kevin"]).toBe(3);
    expect(p.metrics.load["dwight"]).toBe(2);
  });

  it("reports a seat nobody can take, and why each drummer could not", () => {
    const p = buildSchedule({
      ministry: band,
      volunteers: team,
      services: [sunday("2027-01-10")],
      unavailability: [
        { volunteerId: "kevin", date: "2027-01-10" },
        { volunteerId: "dwight", date: "2027-01-10" },
      ],
    });
    expect(p.gaps).toEqual([
      {
        seat: { serviceId: "2027-01-10", roleId: "drums", index: 0 },
        excluded: [
          { volunteerId: "dwight", rules: ["unavailable"] },
          { volunteerId: "kevin", rules: ["unavailable"] },
        ],
      },
    ]);
    expect(p.metrics).toMatchObject({ seats: 4, filled: 3 });
  });

  it("keeps what the leader locked, even on a day the person marked unavailable", () => {
    const p = buildSchedule({
      ministry: band,
      volunteers: team,
      services: january,
      unavailability: [{ volunteerId: "oscar", date: "2027-01-03" }],
      locked: [{ serviceId: "2027-01-03", roleId: "keys", volunteerId: "oscar" }],
    });
    expect(who(p.assignments, "2027-01-03", "keys")).toEqual(["oscar"]);
    expect(p.lockedProblems).toEqual([
      { assignment: { serviceId: "2027-01-03", roleId: "keys", volunteerId: "oscar" }, rules: ["unavailable"], kept: true },
    ]);
    expect(p.steps[p.assignments.findIndex((a) => a.volunteerId === "oscar" && a.serviceId === "2027-01-03")]).toBe(
      "locked",
    );
  });

  it("drops a lock that can never be valid (the person does not play the role)", () => {
    const p = buildSchedule({
      ministry: band,
      volunteers: team,
      services: [sunday("2027-01-10")],
      unavailability: [],
      locked: [{ serviceId: "2027-01-10", roleId: "drums", volunteerId: "pam" }],
    });
    expect(p.lockedProblems[0]).toMatchObject({ rules: ["not-qualified"], kept: false });
    expect(who(p.assignments, "2027-01-10", "drums")).not.toContain("pam");
  });

  it("lets Pam sing and play keys at the same service when nobody else can play", () => {
    const small = [person("Pam", ["vocals", "keys"]), person("Angela", ["vocals"]), person("Kevin", ["drums"])];
    const p = buildSchedule({ ministry: band, volunteers: small, services: [sunday("2027-01-10")], unavailability: [] });
    expect(p.gaps).toEqual([]);
    expect(who(p.assignments, "2027-01-10", "keys")).toEqual(["pam"]);
    expect(who(p.assignments, "2027-01-10", "vocals")).toEqual(["angela", "pam"]);
  });

  it("moves someone to cover a seat greedy left empty (repair)", () => {
    // Oscar (keys only) has limit 1. Greedy may spend Pam on vocals at the first
    // service, then nobody is left for keys at the second; repair swaps them.
    const small = [
      person("Pam", ["vocals", "keys"], 1),
      person("Oscar", ["keys"], 1),
      person("Angela", ["vocals"], 2),
      person("Erin", ["vocals"], 2),
      person("Kevin", ["drums"], 2),
    ];
    const services = [sunday("2027-01-03"), sunday("2027-01-10")];
    const p = buildSchedule({ ministry: band, volunteers: small, services, unavailability: [] });
    expect(p.gaps).toEqual([]);
    expect(who(p.assignments, "2027-01-03", "keys").length + who(p.assignments, "2027-01-10", "keys").length).toBe(2);
  });

  it("uses previous months to break ties: whoever served more before rests now", () => {
    const drummers = [person("Kevin", ["drums"]), person("Dwight", ["drums"])];
    const history = {
      services: [sunday("2026-12-06"), sunday("2026-12-13")],
      assignments: [
        { serviceId: "2026-12-06", roleId: "drums", volunteerId: "dwight" },
        { serviceId: "2026-12-13", roleId: "drums", volunteerId: "dwight" },
      ],
      attendance: [],
    };
    const p = buildSchedule({
      ministry: { ...band, roles: [band.roles[2]!] },
      volunteers: drummers,
      services: [sunday("2027-01-10")],
      unavailability: [],
      history,
    });
    expect(who(p.assignments, "2027-01-10", "drums")).toEqual(["kevin"]);
  });

  it("is deterministic: the same input gives the same schedule, whatever the input order", () => {
    const input = { ministry: band, volunteers: team, services: january, unavailability: [] };
    const a = buildSchedule(input);
    const b = buildSchedule({ ...input, volunteers: [...team].reverse(), services: [...january].reverse() });
    expect(sortAssignments(b.assignments)).toEqual(sortAssignments(a.assignments));
  });
});

function sortAssignments<T extends { serviceId: string; roleId: string; volunteerId: string }>(xs: T[]): string[] {
  return xs.map((a) => `${a.serviceId}/${a.roleId}/${a.volunteerId}`).sort();
}
