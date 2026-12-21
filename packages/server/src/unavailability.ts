import { type Day, type Unavailability, type Volunteer, monthRange } from "@church-ops-mcp/core";

const DAY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-\d{2}$/;

export const MAX_DATES = 31;

/** Lowercase, no accents: "JOSÉ" and "jose" are the same name. */
const normalize = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Checks `YYYY-MM-DD` as a real calendar day (no `Date`), collapses
 * duplicates and sorts. Throws naming every bad entry, so nothing is saved
 * when any date is wrong.
 */
export function parseDates(dates: string[]): Day[] {
  if (dates.length === 0) throw new Error("dates is empty: give at least one day, YYYY-MM-DD");
  const invalid = dates.filter((d) => {
    if (!DAY_PATTERN.test(d)) return true;
    const day = Number(d.slice(8, 10));
    return day < 1 || day > Number(monthRange(d.slice(0, 7)).to.slice(8, 10));
  });
  if (invalid.length > 0) {
    throw new Error(`Invalid dates: ${invalid.map((d) => JSON.stringify(d)).join(", ")}. Use real calendar days as YYYY-MM-DD.`);
  }
  const unique = [...new Set(dates)].sort(byText);
  if (unique.length > MAX_DATES) throw new Error(`Too many dates: ${unique.length} (at most ${MAX_DATES})`);
  return unique;
}

/**
 * Finds one volunteer by exact id or by first name (case and accents ignored,
 * no approximation). Throws listing the candidates when none or several match.
 */
export function resolveVolunteer(query: string, volunteers: Volunteer[]): Volunteer {
  const byId = volunteers.find((v) => v.id === query);
  if (byId) return byId;
  const wanted = normalize(query);
  const matches = volunteers.filter((v) => normalize(v.name) === wanted).sort((a, b) => byText(a.id, b.id));
  if (matches.length === 1) return matches[0]!;
  if (matches.length === 0) {
    const names = [...volunteers].sort((a, b) => byText(a.name, b.name) || byText(a.id, b.id));
    throw new Error(
      `No volunteer named "${query}" in this ministry. Volunteers: ${names.map((v) => `${v.name} (${v.id})`).join(", ")}`,
    );
  }
  throw new Error(
    `"${query}" matches more than one volunteer: ${matches.map((v) => `${v.name} (${v.id})`).join(", ")}. Ask which one, then use the id.`,
  );
}

/** Splits the wanted days into new absences and ones that already exist (kept as they are). */
export function planUnavailability(input: {
  volunteerId: string;
  dates: Day[];
  note?: string;
  existing: Unavailability[];
}): { recorded: Unavailability[]; alreadyExisted: Day[] } {
  const have = new Set(input.existing.filter((u) => u.volunteerId === input.volunteerId).map((u) => u.date));
  const recorded: Unavailability[] = [];
  const alreadyExisted: Day[] = [];
  for (const date of input.dates) {
    if (have.has(date)) alreadyExisted.push(date);
    else recorded.push({ volunteerId: input.volunteerId, date, ...(input.note ? { note: input.note } : {}) });
  }
  return { recorded, alreadyExisted };
}
