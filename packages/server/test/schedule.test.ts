import { describe, expect, it } from "vitest";
import { monthRange } from "../src/schedule.ts";

describe("monthRange", () => {
  it("ends January on the 31st and April on the 30th", () => {
    expect(monthRange("2027-01")).toEqual({ from: "2027-01-01", to: "2027-01-31" });
    expect(monthRange("2027-04")).toEqual({ from: "2027-04-01", to: "2027-04-30" });
  });

  it("ends February on the 28th, or the 29th in a leap year", () => {
    expect(monthRange("2027-02").to).toBe("2027-02-28");
    expect(monthRange("2028-02").to).toBe("2028-02-29");
    expect(monthRange("2100-02").to).toBe("2100-02-28");
    expect(monthRange("2000-02").to).toBe("2000-02-29");
  });
});
