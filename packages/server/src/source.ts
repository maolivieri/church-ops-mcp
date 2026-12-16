import type { DataSource } from "@church-ops-mcp/core";
import { FixtureSource } from "@church-ops-mcp/adapter-fixture";

const SOURCES: Record<string, () => DataSource> = {
  // Fictitious church with the planned month partly scheduled, for trying it out.
  fixture: () => new FixtureSource({ scheduledMonth: true }),
};

export const ACCEPTED_SOURCES = Object.keys(SOURCES);

/** Picks the data source from `CHURCH_OPS_SOURCE`. No silent default. */
export function sourceFromEnv(env: Record<string, string | undefined>): DataSource {
  const name = env.CHURCH_OPS_SOURCE;
  const make = name === undefined ? undefined : Object.hasOwn(SOURCES, name) ? SOURCES[name] : undefined;
  if (!make) {
    throw new Error(
      `CHURCH_OPS_SOURCE is ${name === undefined ? "not set" : `"${name}"`}; accepted values: ${ACCEPTED_SOURCES.join(", ")}`,
    );
  }
  return make();
}
