import { type Day, type History, type NeverPair, type TogetherPair, type Volunteer, partnerships } from "@church-ops-mcp/core";
import { resolveVolunteer } from "./unavailability.ts";

export const DEFAULT_LIMIT = 10;

export interface PartnershipsView {
  from: Day;
  to: Day;
  volunteer?: { id: string; name: string };
  /** Pairs that served together, most first. At most `limit`; `total` counts all. */
  together: { total: number; pairs: TogetherPair[] };
  /** Pairs scheduled in the period who never served together. */
  never: { total: number; pairs: NeverPair[] };
}

/** Shapes the core analysis for the tool: resolves the volunteer's name and cuts each list at `limit`. */
export function buildPartnerships(input: {
  volunteers: Volunteer[];
  history: History;
  from: Day;
  to: Day;
  volunteer?: string;
  limit?: number;
}): PartnershipsView {
  const person = input.volunteer === undefined ? undefined : resolveVolunteer(input.volunteer, input.volunteers);
  const limit = input.limit ?? DEFAULT_LIMIT;
  const result = partnerships(input.volunteers, input.history, { from: input.from, to: input.to }, person?.id);
  return {
    from: input.from,
    to: input.to,
    ...(person && { volunteer: { id: person.id, name: person.name } }),
    together: { total: result.together.length, pairs: result.together.slice(0, limit) },
    never: { total: result.never.length, pairs: result.never.slice(0, limit) },
  };
}
