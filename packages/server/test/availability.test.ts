import { FixtureSource } from "@church-ops-mcp/adapter-fixture";
import type { Assignment, Ministry, Service, Unavailability, Volunteer } from "@church-ops-mcp/core";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { buildAvailability, type AvailabilityView } from "../src/availability.ts";
import { createServer } from "../src/server.ts";

const ministry: Ministry = {
  id: "worship",
  name: "Louvor",
  monthlyLimit: 2,
  allowedCombos: [],
  roles: [
    { id: "acoustic", name: "Violão", needed: 1 },
    { id: "electric", name: "Guitarra", needed: 1 },
  ],
};
const volunteers: Volunteer[] = [
  { id: "jim", name: "Jim", roleIds: ["acoustic", "electric"] },
  { id: "creed", name: "Creed", roleIds: ["electric"] },
  { id: "andy", name: "Andy", roleIds: ["acoustic"] },
];
const services: Service[] = [
  { id: "s17", title: "Culto", date: "2027-01-17", time: "19:00" },
  { id: "s10b", title: "Culto", date: "2027-01-10", time: "19:00" },
  { id: "s10a", title: "Culto da manhã", date: "2027-01-10", time: "09:00" },
  { id: "feb", title: "Culto", date: "2027-02-07", time: "19:00" },
];
const base = { ministry, month: "2027-01", services, volunteers, unavailability: [], assignments: [] };
const names = (people: { name: string }[]) => people.map((p) => p.name);

describe("buildAvailability", () => {
  it("orders services by date and time and roles as the ministry does, leaving other months out", () => {
    const view = buildAvailability(base);
    expect(view.services.map((s) => s.id)).toEqual(["s10a", "s10b", "s17"]);
    expect(view.services[0]!.roles.map((r) => r.roleId)).toEqual(["acoustic", "electric"]);
  });

  it("lists who plays each role, by name, all free when nobody is away", () => {
    const electric = buildAvailability(base).services[2]!.roles[1]!;
    expect(names(electric.available)).toEqual(["Creed", "Jim"]);
    expect(electric.unavailable).toEqual([]);
  });

  it("shows an absent person as unavailable, with the note, in every role they play", () => {
    const unavailability: Unavailability[] = [{ volunteerId: "jim", date: "2027-01-17", note: "viaja" }];
    const [acoustic, electric] = buildAvailability({ ...base, unavailability }).services[2]!.roles;
    expect(acoustic!.unavailable).toEqual([{ id: "jim", name: "Jim", note: "viaja" }]);
    expect(names(acoustic!.available)).toEqual(["Andy"]);
    expect(electric!.unavailable).toEqual([{ id: "jim", name: "Jim", note: "viaja" }]);
    expect(names(electric!.available)).toEqual(["Creed"]);
  });

  it("an absence is per day: it covers both services of that day only", () => {
    const unavailability: Unavailability[] = [{ volunteerId: "jim", date: "2027-01-10" }];
    const view = buildAvailability({ ...base, unavailability, volunteer: "jim", role: "acoustic" });
    const state = (id: string) => {
      const r = view.services.find((s) => s.id === id)!.roles[0]!;
      return r.unavailable.length ? "unavailable" : "available";
    };
    expect([state("s10a"), state("s10b"), state("s17")]).toEqual(["unavailable", "unavailable", "available"]);
    expect(view.services[0]!.roles[0]!.unavailable[0]).toEqual({ id: "jim", name: "Jim" });
  });

  it("marks who is already scheduled at the service, without taking them off the list", () => {
    const assignments: Assignment[] = [{ serviceId: "s17", roleId: "electric", volunteerId: "jim" }];
    const [acoustic, electric] = buildAvailability({ ...base, assignments }).services[2]!.roles;
    expect(acoustic!.available.find((p) => p.name === "Jim")).toEqual({ id: "jim", name: "Jim", assigned: true });
    expect(electric!.available.find((p) => p.name === "Jim")!.assigned).toBe(true);
    expect(electric!.available.find((p) => p.name === "Creed")!.assigned).toBeUndefined();
  });

  it("filters by role and by volunteer", () => {
    const view = buildAvailability({ ...base, role: "electric" });
    expect(view.services[0]!.roles.map((r) => r.roleId)).toEqual(["electric"]);
    const one = buildAvailability({ ...base, volunteer: "andy" });
    expect(one.services[0]!.roles.map((r) => names(r.available))).toEqual([["Andy"], []]);
  });

  it("answers empty for a month without services", () => {
    expect(buildAvailability({ ...base, month: "2027-03" }).services).toEqual([]);
  });

  it("says which role or volunteer does not exist", () => {
    expect(() => buildAvailability({ ...base, role: "flute" })).toThrow(/flute/);
    expect(() => buildAvailability({ ...base, volunteer: "kevin" })).toThrow(/kevin/);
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
  client.callTool({ name: "list_availability", arguments: { ministry: "worship", ...args } });

describe("list_availability", () => {
  it("is read-only", async () => {
    const client = await connect(new FixtureSource());
    const tool = (await client.listTools()).tools.find((t) => t.name === "list_availability")!;
    expect(tool.annotations?.readOnlyHint).toBe(true);
  });

  it("shows Jim absent with the note on the 17th and free on the other Sundays", async () => {
    const source = new FixtureSource({ scheduledMonth: true });
    const away = (await source.getUnavailability("2027-01-01", "2027-01-31")).filter((u) => u.volunteerId === "jim");
    // The fixture draws its own absences, so compare against them plus the one added here.
    await source.saveUnavailability([{ volunteerId: "jim", date: "2027-01-17", note: "viaja" }]);
    const client = await connect(source);
    const result = await call(client, { month: "2027-01", volunteer: "jim", role: "acoustic" });
    const view = result.structuredContent as unknown as AvailabilityView;
    const jimAway = new Set([...away.map((u) => u.date), "2027-01-17"]);
    for (const s of view.services) {
      expect(s.roles[0]!.unavailable.length > 0).toBe(jimAway.has(s.date));
    }
    const the17th = view.services.find((s) => s.date === "2027-01-17")!.roles[0]!;
    expect(the17th.unavailable).toHaveLength(1);
    expect(the17th.unavailable[0]!.name).toBe("Jim");
    expect(JSON.parse(text(result))).toEqual(view);
  });

  it("covers the whole month without filters, first names only", async () => {
    const client = await connect(new FixtureSource({ scheduledMonth: true }));
    const view = (await call(client, { month: "2027-01" })).structuredContent as unknown as AvailabilityView;
    expect(view.services).toHaveLength(5);
    expect(view.services[0]!.roles.map((r) => r.role)).toEqual(["Vocal", "Violão", "Teclado", "Guitarra", "Baixo", "Bateria"]);
    const people = view.services.flatMap((s) => s.roles.flatMap((r) => [...r.available, ...r.unavailable]));
    for (const p of people) expect(p.name).toMatch(/^[A-Z][a-z]+$/);
    expect(people.some((p) => p.assigned)).toBe(true);
  });

  it("answers empty, not an error, for a month without services", async () => {
    const client = await connect(new FixtureSource());
    const result = await call(client, { month: "2027-02" });
    expect(result.isError).toBeFalsy();
    expect((result.structuredContent as unknown as AvailabilityView).services).toEqual([]);
  });

  it("errors clearly for an unknown ministry, role, volunteer or a bad month", async () => {
    const client = await connect(new FixtureSource());
    const unknownMinistry = await call(client, { ministry: "kids", month: "2027-01" });
    expect(unknownMinistry.isError).toBe(true);
    expect(text(unknownMinistry)).toContain("kids");
    const unknownRole = await call(client, { month: "2027-01", role: "flute" });
    expect(unknownRole.isError).toBe(true);
    expect(text(unknownRole)).toContain("flute");
    const unknownVolunteer = await call(client, { month: "2027-01", volunteer: "kevin-x" });
    expect(unknownVolunteer.isError).toBe(true);
    expect(text(unknownVolunteer)).toContain("kevin-x");
    const badMonth = await call(client, { month: "janeiro" });
    expect(badMonth.isError).toBe(true);
    expect(text(badMonth)).toContain("YYYY-MM");
  });
});
