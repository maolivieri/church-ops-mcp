import type { Month } from "./types.ts";

/** `YYYY-MM`, months 01–12. */
export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

const isLeapYear = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

/**
 * First and last day of a month, as text (never through `Date`). Calendar
 * arithmetic, not a business rule: shared by the server and the fake church-ops.
 */
export function monthRange(month: Month): { from: string; to: string } {
  const year = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  const days = m === 2 ? (isLeapYear(year) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31;
  return { from: `${month}-01`, to: `${month}-${String(days).padStart(2, "0")}` };
}
