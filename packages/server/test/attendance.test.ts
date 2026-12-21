import { FixtureSource } from "@church-ops-mcp/adapter-fixture";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { parsePeriod } from "../src/attendance.ts";
import { createServer } from "../src/server.ts";

describe("parsePeriod", () => {
  it("accepts a period with the same first and last day", () => {
    expect(parsePeriod("2027-01-10", "2027-01-10")).toEqual({ from: "2027-01-10", to: "2027-01-10" });
  });

  it("refuses an impossible date, naming it", () => {
    expect(() => parsePeriod("2027-02-30", "2027-03-10")).toThrow(/"2027-02-30"/);
  });

  it("refuses a start after the end", () => {
    expect(() => parsePeriod("2027-03-10", "2027-03-01")).toThrow(/after/);
  });

  it("accepts 366 days and refuses 367", () => {
    expect(parsePeriod("2027-01-01", "2028-01-02").to).toBe("2028-01-02");
    expect(() => parsePeriod("2027-01-01", "2028-01-03")).toThrow(/too long/i);
  });
});

async function connect(source: FixtureSource) {
  const server = createServer(source);
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0.0.0" });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return client;
}

const text = (result: unknown) => (result as { content: { text: string }[] }).content[0]!.text;
const call = (client: Client, args: Record<string, unknown>) =>
  client.callTool({ name: "attendance_report", arguments: { ministry: "worship", ...args } });

describe("attendance_report", () => {
  it("is read-only", async () => {
    const client = await connect(new FixtureSource());
    const tool = (await client.listTools()).tools.find((t) => t.name === "attendance_report")!;
    expect(tool.annotations).toMatchObject({ readOnlyHint: true });
  });

  it("returns one row per volunteer: Jim missed 1 service and declared 1 absence", async () => {
    const source = new FixtureSource();
    const volunteers = await source.getVolunteers("worship");
    const jim = volunteers.find((v) => v.name === "Jim")!;
    const service = { id: "t1", title: "Culto", date: "2031-05-04", time: "19:00" };
    source.data.services = [service];
    source.data.assignments = [{ serviceId: "t1", roleId: jim.roleIds[0]!, volunteerId: jim.id }];
    source.data.attendance = [{ serviceId: "t1", volunteerId: jim.id, status: "absent" }];
    source.data.unavailability = [{ volunteerId: jim.id, date: "2031-05-11" }];
    const client = await connect(source);

    const result = await call(client, { from: "2031-05-01", to: "2031-05-31" });
    const report = JSON.parse(text(result)) as { volunteers: { id: string; name: string; scheduled: number; absent: number; declaredAbsences: number }[] };
    expect(report.volunteers).toHaveLength(volunteers.length);
    expect(report.volunteers[0]).toEqual({ id: jim.id, name: "Jim", scheduled: 1, served: 0, absent: 1, pending: 0, declaredAbsences: 1 });
    expect(report.volunteers.slice(1).every((r) => r.scheduled === 0 && r.absent === 0 && r.declaredAbsences === 0)).toBe(true);
  });

  it("explains a bad period as an error", async () => {
    const client = await connect(new FixtureSource());
    const result = await call(client, { from: "2027-03-10", to: "2027-03-01" });
    expect(result.isError).toBe(true);
    expect(text(result)).toMatch(/after/);
  });

  it("passes church-ops's refusal on, with no partial data", async () => {
    class Refusing extends FixtureSource {
      override async getHistory(): Promise<never> {
        throw new Error("Forbidden: only leaders can see attendance");
      }
    }
    const client = await connect(new Refusing());
    const result = await call(client, { from: "2027-01-01", to: "2027-01-31" });
    expect(result.isError).toBe(true);
    expect(text(result)).toBe("Forbidden: only leaders can see attendance");
  });
});
