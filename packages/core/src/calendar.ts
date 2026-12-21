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

const DAY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-\d{2}$/;

/** True for a real calendar day written `YYYY-MM-DD`. No `Date`. */
export function isCalendarDay(day: string): boolean {
  if (!DAY_PATTERN.test(day)) return false;
  const n = Number(day.slice(8, 10));
  return n >= 1 && n <= Number(monthRange(day.slice(0, 7)).to.slice(8, 10));
}

/** Days since a fixed origin (proleptic Gregorian) of a valid `YYYY-MM-DD`; only for differences. */
function dayNumber(day: string): number {
  let y = Number(day.slice(0, 4));
  const m = Number(day.slice(5, 7));
  const d = Number(day.slice(8, 10));
  if (m <= 2) y -= 1;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const mp = (m + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe;
}

/** Days from `from` to `to` (negative when `to` is earlier). Both must be valid days. */
export function daysBetween(from: string, to: string): number {
  return dayNumber(to) - dayNumber(from);
}
