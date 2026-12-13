import { describe, expect, it } from "vitest";
import { violations } from "../src/index.ts";
import { band, person } from "./helpers.ts";

const base = {
  ministry: band,
  serviceId: "s1",
  serviceDate: "2027-01-10",
  unavailableDays: new Set<string>(),
  assignments: [],
};

describe("hard rules", () => {
  it("H1: nobody is scheduled in a role they do not play", () => {
    expect(violations({ ...base, volunteer: person("Kevin", ["drums"]), roleId: "keys" })).toContain("not-qualified");
  });

  it("H2: the same person cannot take the same role twice at one service", () => {
    const pam = person("Pam", ["vocals"]);
    const assignments = [{ serviceId: "s1", roleId: "vocals", volunteerId: "pam" }];
    expect(violations({ ...base, volunteer: pam, roleId: "vocals", assignments })).toContain("already-in-role");
  });

  it("H3: nobody is scheduled on a day they said they cannot serve", () => {
    const jim = person("Jim", ["keys"]);
    expect(violations({ ...base, volunteer: jim, roleId: "keys", unavailableDays: new Set(["2027-01-10"]) })).toEqual([
      "unavailable",
    ]);
  });

  it("H4: nobody goes over their monthly limit, and a personal limit beats the ministry's", () => {
    const pam = person("Pam", ["keys"], 1);
    const assignments = [{ serviceId: "s0", roleId: "keys", volunteerId: "pam" }];
    expect(violations({ ...base, volunteer: pam, roleId: "keys", assignments })).toEqual(["monthly-limit"]);
    const oscar = person("Oscar", ["keys"]);
    const oscarOnce = [{ serviceId: "s0", roleId: "keys", volunteerId: "oscar" }];
    expect(violations({ ...base, volunteer: oscar, roleId: "keys", assignments: oscarOnce })).toEqual([]);
  });

  it("H5: two roles at one service only when the pair is allowed", () => {
    const pam = person("Pam", ["vocals", "keys", "drums"]);
    const singing = [{ serviceId: "s1", roleId: "vocals", volunteerId: "pam" }];
    expect(violations({ ...base, volunteer: pam, roleId: "keys", assignments: singing })).toEqual([]);
    expect(violations({ ...base, volunteer: pam, roleId: "drums", assignments: singing })).toEqual(["other-role"]);
  });

  it("a second role at the same service does not count as another service towards the limit", () => {
    const pam = person("Pam", ["vocals", "keys"], 1);
    const singing = [{ serviceId: "s1", roleId: "vocals", volunteerId: "pam" }];
    expect(violations({ ...base, volunteer: pam, roleId: "keys", assignments: singing })).toEqual([]);
  });
});
