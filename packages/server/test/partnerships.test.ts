import { FixtureSource } from "@church-ops-mcp/adapter-fixture";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { createServer } from "../src/server.ts";

async function connect(source: FixtureSource) {
  const server = createServer(source);
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0.0.0" });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return client;
}

interface View {
  volunteer?: { id: string; name: string };
  together: { total: number; pairs: { a: { name: string }; b: { name: string }; count: number }[] };
  never: { total: number; pairs: { a: { name: string }; b: { name: string } }[] };
}

async function ask(args: Record<string, unknown>) {
  const client = await connect(new FixtureSource());
  const result = await client.callTool({
    name: "partnerships",
    arguments: { ministry: "worship", from: "2026-10-01", to: "2026-12-31", ...args },
  });
  return { result, view: result.structuredContent as unknown as View };
}

describe("partnerships tool", () => {
  it("is read-only", async () => {
    const client = await connect(new FixtureSource());
    const tool = (await client.listTools()).tools.find((t) => t.name === "partnerships")!;
    expect(tool.annotations).toMatchObject({ readOnlyHint: true });
  });

  it("puts Jim and Pam at the top, with how many services they served at together", async () => {
    const { view } = await ask({});
    const top = view.together.pairs[0]!;
    expect([top.a.name, top.b.name].sort()).toEqual(["Jim", "Pam"]);
    expect(top.count).toBeGreaterThan(1);
    expect(view.together.pairs.length).toBeLessThanOrEqual(10);
    expect(view.together.total).toBeGreaterThanOrEqual(view.together.pairs.length);
  });

  it("cuts both lists at limit but still reports the totals", async () => {
    const full = (await ask({ limit: 200 })).view;
    const { view } = await ask({ limit: 2 });
    expect(view.together.pairs).toHaveLength(2);
    expect(view.together.total).toBe(full.together.total);
    expect(view.never.total).toBe(full.never.total);
    expect(view.never.pairs.length).toBeLessThanOrEqual(2);
  });

  it("for Ryan returns only pairs that include him, found by first name", async () => {
    const { view } = await ask({ volunteer: "ryan", limit: 200 });
    expect(view.volunteer?.name).toBe("Ryan");
    const all = [...view.together.pairs, ...view.never.pairs];
    expect(all.length).toBeGreaterThan(0);
    expect(all.every((p) => p.a.name === "Ryan")).toBe(true);
  });

  it("answers empty, not an error, for a period without services", async () => {
    const { result, view } = await ask({ from: "2020-01-01", to: "2020-01-31" });
    expect(result.isError).toBeFalsy();
    expect(view.together).toEqual({ total: 0, pairs: [] });
    expect(view.never).toEqual({ total: 0, pairs: [] });
  });

  it("is a clear error for an unknown ministry or volunteer, or a bad period", async () => {
    const text = (r: unknown) => (r as { content: { text: string }[] }).content[0]!.text;
    const ministry = await ask({ ministry: "youth" });
    expect(ministry.result.isError).toBe(true);
    expect(text(ministry.result)).toMatch(/youth/);
    const volunteer = await ask({ volunteer: "Zelda" });
    expect(volunteer.result.isError).toBe(true);
    expect(text(volunteer.result)).toMatch(/Zelda/);
    const period = await ask({ from: "2026-12-31", to: "2026-10-01" });
    expect(period.result.isError).toBe(true);
  });
});
