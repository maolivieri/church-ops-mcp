import { FixtureSource } from "@church-ops-mcp/adapter-fixture";
import type { Volunteer } from "@church-ops-mcp/core";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import type { AvailabilityView } from "../src/availability.ts";
import { createServer } from "../src/server.ts";
import { parseDates, planUnavailability, resolveVolunteer } from "../src/unavailability.ts";

const people: Volunteer[] = [
  { id: "jim", name: "Jim", roleIds: ["a"] },
  { id: "jose", name: "José", roleIds: ["a"] },
  { id: "pam1", name: "Pam", roleIds: ["a"] },
  { id: "pam2", name: "Pam", roleIds: ["a"] },
];

describe("resolveVolunteer", () => {
  it("finds Jim ignoring case, and José without the accent", () => {
    expect(resolveVolunteer("jim", people).id).toBe("jim");
    expect(resolveVolunteer("JIM", people).id).toBe("jim");
    expect(resolveVolunteer("jose", people).id).toBe("jose");
  });
  it("accepts the exact id", () => {
    expect(resolveVolunteer("pam2", people).id).toBe("pam2");
  });
  it("does not approximate: Jimmy is not Jim", () => {
    expect(() => resolveVolunteer("Jimmy", people)).toThrow(/No volunteer named "Jimmy".*Jim \(jim\)/);
  });
  it("lists the candidates when two people share the name", () => {
    expect(() => resolveVolunteer("Pam", people)).toThrow(/Pam \(pam1\), Pam \(pam2\)/);
  });
});

describe("parseDates", () => {
  it("sorts and collapses repeated days", () => {
    expect(parseDates(["2027-01-24", "2027-01-17", "2027-01-24"])).toEqual(["2027-01-17", "2027-01-24"]);
  });
  it.each(["2027-02-30", "17/01/2027", "2027-1-17", "2027-13-01", "2027-01-00", "2027-02-29"])("rejects %s", (d) => {
    expect(() => parseDates(["2027-01-17", d])).toThrow(/Invalid dates/);
  });
  it("accepts February 29th of a leap year", () => {
    expect(parseDates(["2028-02-29"])).toEqual(["2028-02-29"]);
  });
  it("rejects an empty list and more than 31 days", () => {
    expect(() => parseDates([])).toThrow(/empty/);
    const many = Array.from({ length: 32 }, (_, i) => `2027-${i < 16 ? "01" : "03"}-${String((i % 16) + 1).padStart(2, "0")}`);
    expect(() => parseDates(many)).toThrow(/Too many/);
  });
});

describe("planUnavailability", () => {
  it("keeps what exists untouched and records only the new days", () => {
    const plan = planUnavailability({
      volunteerId: "jim",
      dates: ["2027-01-17", "2027-01-24"],
      note: "viagem",
      existing: [
        { volunteerId: "jim", date: "2027-01-17", note: "médico" },
        { volunteerId: "creed", date: "2027-01-24" },
      ],
    });
    expect(plan.alreadyExisted).toEqual(["2027-01-17"]);
    expect(plan.recorded).toEqual([{ volunteerId: "jim", date: "2027-01-24", note: "viagem" }]);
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

async function setup() {
  const source = new FixtureSource({ scheduledMonth: true });
  source.data.unavailability = [];
  const jim = (await source.getVolunteers("worship")).find((v) => v.name === "Jim")!;
  return { source, client: await connect(source), jim };
}

const call = (client: Client, args: Record<string, unknown>) =>
  client.callTool({ name: "record_unavailability", arguments: { ministry: "worship", volunteer: "Jim", ...args } });

describe("record_unavailability", () => {
  it("is listed as a write tool", async () => {
    const { client } = await setup();
    const tool = (await client.listTools()).tools.find((t) => t.name === "record_unavailability")!;
    expect(tool.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: false, idempotentHint: true });
  });

  it("with dryRun shows Jim and the two days and saves nothing", async () => {
    const { source, client, jim } = await setup();
    const result = await call(client, { dates: ["2027-01-17", "2027-01-24"], dryRun: true });
    expect(result.structuredContent).toMatchObject({
      dryRun: true,
      volunteer: { id: jim.id, name: "Jim" },
      recorded: ["2027-01-17", "2027-01-24"],
      alreadyExisted: [],
    });
    expect(await source.getUnavailability("2027-01-01", "2027-01-31")).toEqual([]);
  });

  it("saves both days and they show up in list_availability", async () => {
    const { source, client, jim } = await setup();
    await call(client, { dates: ["2027-01-17", "2027-01-24"], note: "viagem" });
    const saved = await source.getUnavailability("2027-01-01", "2027-01-31");
    expect(saved).toEqual([
      { volunteerId: jim.id, date: "2027-01-17", note: "viagem" },
      { volunteerId: jim.id, date: "2027-01-24", note: "viagem" },
    ]);
    const view = (
      await client.callTool({
        name: "list_availability",
        arguments: { ministry: "worship", month: "2027-01", volunteer: jim.id },
      })
    ).structuredContent as unknown as AvailabilityView;
    const s17 = view.services.find((s) => s.date === "2027-01-17")!;
    const absent = s17.roles.flatMap((r) => r.unavailable);
    expect(absent.length).toBeGreaterThan(0);
    expect(absent.every((p) => p.id === jim.id && p.note === "viagem")).toBe(true);
  });

  it("does not duplicate nor change an existing absence, and a second call changes nothing", async () => {
    const { source, client, jim } = await setup();
    source.data.unavailability.push({ volunteerId: jim.id, date: "2027-01-17", note: "médico" });
    const first = await call(client, { dates: ["2027-01-17", "2027-01-24"], note: "viagem" });
    expect(first.structuredContent).toMatchObject({ recorded: ["2027-01-24"], alreadyExisted: ["2027-01-17"] });
    const after = await source.getUnavailability("2027-01-01", "2027-01-31");
    expect(after).toEqual([
      { volunteerId: jim.id, date: "2027-01-17", note: "médico" },
      { volunteerId: jim.id, date: "2027-01-24", note: "viagem" },
    ]);
    const again = await call(client, { dates: ["2027-01-17", "2027-01-24"], note: "viagem" });
    expect(again.structuredContent).toMatchObject({ recorded: [], alreadyExisted: ["2027-01-17", "2027-01-24"] });
    expect(await source.getUnavailability("2027-01-01", "2027-01-31")).toEqual(after);
  });

  it("says nothing was found for an unknown name and saves nothing", async () => {
    const { source, client } = await setup();
    const result = await call(client, { volunteer: "Zorro", dates: ["2027-01-17"] });
    expect(result.isError).toBe(true);
    expect(text(result)).toContain("Zorro");
    expect(await source.getUnavailability("2027-01-01", "2027-01-31")).toEqual([]);
  });

  it("lists the candidates when a name matches two people and saves nothing", async () => {
    const { source, client } = await setup();
    source.data.volunteers = [...source.data.volunteers, { id: "jim-2", name: "Jim", roleIds: ["vocals"] }];
    const result = await call(client, { dates: ["2027-01-17"] });
    expect(result.isError).toBe(true);
    expect(text(result)).toMatch(/Jim \(.+\), Jim \(jim-2\)/);
    expect(await source.getUnavailability("2027-01-01", "2027-01-31")).toEqual([]);
  });

  it.each(["2027-02-30", "17/01/2027"])("refuses %s even with a valid day beside it", async (bad) => {
    const { source, client } = await setup();
    const result = await call(client, { dates: ["2027-01-17", bad] });
    expect(result.isError).toBe(true);
    expect(text(result)).toContain(bad);
    expect(await source.getUnavailability("2027-01-01", "2027-12-31")).toEqual([]);
  });

  it("refuses an empty list", async () => {
    const { client } = await setup();
    const result = await call(client, { dates: [] });
    expect(result.isError).toBe(true);
  });

  it("refuses an unknown ministry and saves nothing", async () => {
    const { source, client } = await setup();
    const result = await call(client, { ministry: "kids", dates: ["2027-01-17"] });
    expect(result.isError).toBe(true);
    expect(text(result)).toContain("kids");
    expect(await source.getUnavailability("2027-01-01", "2027-01-31")).toEqual([]);
  });

  it("tells in assignedOn where Jim is already scheduled, without changing the schedule", async () => {
    const { source, client, jim } = await setup();
    const service = source.data.services.find((s) => s.date === "2027-01-17")!;
    source.data.assignments = source.data.assignments.filter((a) => a.volunteerId !== jim.id);
    source.data.assignments.push({ serviceId: service.id, roleId: jim.roleIds[0]!, volunteerId: jim.id });
    const before = structuredClone(source.data.assignments);
    const result = await call(client, { dates: ["2027-01-17", "2027-01-24"] });
    expect(result.isError, text(result)).toBeFalsy();
    expect(result.structuredContent).toMatchObject({ assignedOn: ["2027-01-17"] });
    expect(source.data.assignments).toEqual(before);
  });
});
