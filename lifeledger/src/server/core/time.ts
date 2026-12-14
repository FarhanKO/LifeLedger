// Time helpers. We store UTC in the database and show Asia/Dhaka (UTC+6, no daylight saving).
// A "day" (due date, event date) is a Date at UTC midnight, which is exactly how Prisma
// returns @db.Date columns. SIM_TIME in .env pins "now" so demos match the Figma screens.

const DAY_MS = 24 * 60 * 60 * 1000;
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

export function now(): Date {
  const sim = process.env.SIM_TIME;
  return sim ? new Date(sim) : new Date();
}

/** The Dhaka calendar day of an instant, as a UTC-midnight Date. */
export function dhakaDay(instant: Date = now()): Date {
  const shifted = new Date(instant.getTime() + DHAKA_OFFSET_MS);
  return new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()));
}

/** The Dhaka wall-clock time of an instant as "HH:MM" (e.g. for quiet hours and slot times). */
export function dhakaClock(instant: Date): string {
  return new Date(instant.getTime() + DHAKA_OFFSET_MS).toISOString().slice(11, 16);
}

export function today(): Date {
  return dhakaDay(now());
}

/** Day → "2026-11-09". */
export function ymd(day: Date): string {
  return day.toISOString().slice(0, 10);
}

/** "2026-11-09" → day. */
export function parseYmd(text: string): Date {
  const [y, m, d] = text.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** Noon in Dhaka on that day, used as the timestamp when a user only picks a date. */
export function dhakaNoon(day: Date): Date {
  return new Date(day.getTime() - DHAKA_OFFSET_MS + 12 * 60 * 60 * 1000);
}

/** Start of that Dhaka day as an instant (for timestamp range queries). */
export function dhakaStart(day: Date): Date {
  return new Date(day.getTime() - DHAKA_OFFSET_MS);
}

export function addDays(day: Date, n: number): Date {
  return new Date(day.getTime() + n * DAY_MS);
}

/** Whole days from a to b (positive when b is later). */
export function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / DAY_MS);
}

export function daysInMonth(year: number, month0: number): number {
  return new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
}

/** Same day-of-month n months later, clamped (31 Jan + 1 month → 28/29 Feb). */
export function addMonths(day: Date, n: number, dayOfMonth = day.getUTCDate()): Date {
  const first = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + n, 1));
  const d = Math.min(dayOfMonth, daysInMonth(first.getUTCFullYear(), first.getUTCMonth()));
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), d));
}

/** "2026-11" → first day of that month and first day of the next month. */
export function monthRange(month: string): { start: Date; end: Date } {
  const start = parseYmd(`${month}-01`);
  return { start, end: addMonths(start, 1, 1) };
}

export function monthKey(day: Date): string {
  return ymd(day).slice(0, 7);
}

const dayFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const longFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const monthFmt = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/** Day → "9 Nov". */
export function fmtDay(day: Date): string {
  return dayFmt.format(day);
}

/** Day → "Mon, 9 Nov 2026" (as on the top bar). */
export function fmtLong(day: Date): string {
  return longFmt.format(day).replace(/^(\w+) /, "$1, ");
}

/** Day → "November 2026". */
export function fmtMonth(day: Date): string {
  return monthFmt.format(day);
}
