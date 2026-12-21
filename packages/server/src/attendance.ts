import { type Day, daysBetween, isCalendarDay } from "@church-ops-mcp/core";

/** Longest period the report accepts, in days between `from` and `to`. */
export const MAX_PERIOD_DAYS = 366;

/**
 * Checks the period: real calendar days, `from` not after `to`, at most 366
 * days. Throws a clear message otherwise, so nothing is fetched.
 */
export function parsePeriod(from: string, to: string): { from: Day; to: Day } {
  const invalid = [from, to].filter((d) => !isCalendarDay(d));
  if (invalid.length > 0) {
    throw new Error(`Invalid dates: ${invalid.map((d) => JSON.stringify(d)).join(", ")}. Use real calendar days as YYYY-MM-DD.`);
  }
  const days = daysBetween(from, to);
  if (days < 0) throw new Error(`"from" (${from}) is after "to" (${to})`);
  if (days > MAX_PERIOD_DAYS) throw new Error(`Period too long: ${days} days (at most ${MAX_PERIOD_DAYS})`);
  return { from, to };
}
