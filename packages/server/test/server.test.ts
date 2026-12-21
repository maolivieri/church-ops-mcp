import { FixtureSource } from "@church-ops-mcp/adapter-fixture";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { createServer } from "../src/server.ts";
import type { ScheduleView } from "../src/schedule.ts";
import { sourceFromEnv } from "../src/source.ts";

async function connect(scheduledMonth: boolean) {
  const server = createServer(new FixtureSource({ scheduledMonth }));
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0.0.0" });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return client;
}

const text = (result: unknown) => (result as { content: { text: string }[] }).content[0]!.text;

describe("get_schedule", () => {
  it("shows January's five Sunday services with who plays and the open seats", async () => {
    const client = await connect(true);
    const result = await client.callTool({ name: "get_schedule", arguments: { ministry: "worship", month: "2027-01" } });
    const schedule = result.structuredContent as unknown as ScheduleView;

    expect(schedule.services.map((s) => `${s.date} ${s.time}`)).toEqual([
      "2027-01-03 19:00",
      "2027-01-10 19:00",
      "2027-01-17 19:00",
      "2027-01-24 19:00",
      "2027-01-31 19:00",
    ]);
    const roles = schedule.services[0]!.roles;
    expect(roles.map((r) => r.role)).toEqual(["Vocal", "Violão", "Teclado", "Guitarra", "Baixo", "Bateria"]);
    expect(roles.find((r) => r.roleId === "bass")).toMatchObject({ needed: 1, assigned: [], open: 1 });
    expect(roles.find((r) => r.roleId === "vocals")!.assigned.length).toBeGreaterThan(0);
    expect(schedule.services.flatMap((s) => s.roles).some((r) => r.open > 0)).toBe(true);
    // First names only, and the text is the same JSON.
    for (const r of schedule.services.flatMap((s) => s.roles)) {
      for (const p of r.assigned) expect(p.name).toMatch(/^[A-Z][a-z]+$/);
    }
    expect(JSON.parse(text(result))).toEqual(schedule);
  });

  it("answers an empty list, not an error, for a month without services", async () => {
    const client = await connect(true);
    const result = await client.callTool({ name: "get_schedule", arguments: { ministry: "worship", month: "2027-02" } });
    expect(result.isError).toBeFalsy();
    expect((result.structuredContent as unknown as ScheduleView).services).toEqual([]);
  });

  it("starts the planned month empty when the fixture is not pre-scheduled", async () => {
    const client = await connect(false);
    const result = await client.callTool({ name: "get_schedule", arguments: { ministry: "worship", month: "2027-01" } });
    const schedule = result.structuredContent as unknown as ScheduleView;
    expect(schedule.services).toHaveLength(5);
    expect(schedule.services.flatMap((s) => s.roles).every((r) => r.assigned.length === 0)).toBe(true);
  });

  it("says which ministry does not exist", async () => {
    const client = await connect(true);
    const result = await client.callTool({ name: "get_schedule", arguments: { ministry: "kids", month: "2027-01" } });
    expect(result.isError).toBe(true);
    expect(text(result)).toContain("kids");
  });

  it.each(["2027-1", "janeiro", "2027-13"])("rejects the month %s with a clear message", async (month) => {
    const client = await connect(true);
    const result = await client.callTool({ name: "get_schedule", arguments: { ministry: "worship", month } });
    expect(result.isError).toBe(true);
    expect(text(result)).toContain("YYYY-MM");
  });
});

describe("resources", () => {
  it("lists the tool, the roster and the schedule template", async () => {
    const client = await connect(true);
    expect((await client.listTools()).tools.map((t) => t.name)).toEqual(["get_schedule", "list_availability", "record_unavailability", "attendance_report"]);
    expect((await client.listResources()).resources.map((r) => r.uri)).toEqual(["church-ops://roster"]);
    expect((await client.listResourceTemplates()).resourceTemplates.map((t) => t.uriTemplate)).toEqual([
      "church-ops://schedule/{yyyy-mm}",
    ]);
  });

  it("the roster shows each role, its seats and who plays it, by first name", async () => {
    const client = await connect(true);
    const { contents } = await client.readResource({ uri: "church-ops://roster" });
    const roster = JSON.parse((contents[0] as { text: string }).text);
    const drums = roster.roles.find((r: { id: string }) => r.id === "drums");
    expect(drums.needed).toBe(1);
    expect(drums.volunteers.map((v: { name: string }) => v.name)).toEqual(["Clark", "Dwight", "Kevin"]);
  });

  it("the month resource has the same content as get_schedule", async () => {
    const client = await connect(true);
    const called = await client.callTool({ name: "get_schedule", arguments: { ministry: "worship", month: "2027-01" } });
    const { contents } = await client.readResource({ uri: "church-ops://schedule/2027-01" });
    expect(JSON.parse((contents[0] as { text: string }).text)).toEqual(called.structuredContent);
  });

  it("refuses a badly formatted month in the URI", async () => {
    const client = await connect(true);
    await expect(client.readResource({ uri: "church-ops://schedule/janeiro" })).rejects.toThrow();
  });
});

describe("data source from the environment", () => {
  it("accepts the fixture", () => {
    expect(sourceFromEnv({ CHURCH_OPS_SOURCE: "fixture" })).toBeDefined();
  });

  it.each([undefined, "", "excel", "toString"])("refuses %j and says what is accepted", (value) => {
    expect(() => sourceFromEnv({ CHURCH_OPS_SOURCE: value })).toThrow(/accepted values: fixture/);
  });
});
