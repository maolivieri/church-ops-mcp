import type { Day, Month } from "@church-ops-mcp/core";

/** Calendar arithmetic in UTC, so the result never depends on the machine's timezone. */
export function sundaysOf(month: Month): Day[] {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const out: Day[] = [];
  for (let d = 1; d <= 31; d++) {
    const date = new Date(Date.UTC(y, m - 1, d));
    if (date.getUTCMonth() !== m - 1) break;
    if (date.getUTCDay() === 0) out.push(date.toISOString().slice(0, 10));
  }
  return out;
}

export function addMonths(month: Month, delta: number): Month {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const date = new Date(Date.UTC(y, m - 1 + delta, 1));
  return date.toISOString().slice(0, 7);
}
