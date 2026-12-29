/**
 * Calendar dates as "YYYY-MM-DD" text.
 *
 * Calendar arithmetic runs in UTC. `todayFrom` gets India's calendar date from an instant.
 */
export type ISODate = string;

const DAY_MS = 86_400_000;
const indiaDate = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function toUtc(date: ISODate): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error(`Not a YYYY-MM-DD date: "${date}"`);
  const [year, month, day] = match.slice(1).map(Number);
  const ms = Date.UTC(year, month - 1, day);
  // Date.UTC rolls 30 February over into March, so a changed day means the date doesn't exist.
  const parsed = new Date(ms);
  if (parsed.getUTCDate() !== day || parsed.getUTCMonth() !== month - 1)
    throw new Error(`No such calendar date: "${date}"`);
  return ms;
}

/** One entry per calendar day used. Comparing purchases formats the same year of dates over 100 times. */
const formatted = new Map<number, ISODate>();

function fromUtc(ms: number): ISODate {
  let date = formatted.get(ms);
  if (date === undefined) {
    date = new Date(ms).toISOString().slice(0, 10);
    formatted.set(ms, date);
  }
  return date;
}

export function todayFrom(now: Date): ISODate {
  const { year, month, day } = Object.fromEntries(
    indiaDate.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  if (year === undefined || month === undefined || day === undefined) {
    throw new Error("Could not determine the calendar date in Asia/Kolkata");
  }
  return `${year.padStart(4, "0")}-${month}-${day}`;
}

export function addDays(date: ISODate, days: number): ISODate {
  return fromUtc(toUtc(date) + days * DAY_MS);
}

/** `count` days in a row, starting with `from`. */
export function dateRange(from: ISODate, count: number): ISODate[] {
  const start = toUtc(from);
  return Array.from({ length: count }, (_, i) => fromUtc(start + i * DAY_MS));
}

export function daysBetween(from: ISODate, to: ISODate): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

/** The given day of the month `monthsAhead` later; day 31 becomes the last day of a short month. */
export function dayInMonth(from: ISODate, monthsAhead: number, day: number): ISODate {
  const start = new Date(toUtc(from));
  const year = start.getUTCFullYear();
  const month = start.getUTCMonth() + monthsAhead;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return fromUtc(Date.UTC(year, month, Math.min(day, lastDay)));
}

export function addMonths(date: ISODate, months: number): ISODate {
  return dayInMonth(date, months, Number(date.slice(8)));
}

/** The day of the month that comes some days after payday. After the 31st it goes on into the next month: two days after the 31st is the 2nd. */
export const afterPayday = (payday: number, days: number) => (payday + days > 31 ? payday + days - 31 : payday + days);

/** Every date after `after`, up to and including `until`, that falls on `day` of a month. */
export function monthlyDates(after: ISODate, until: ISODate, day: number): ISODate[] {
  const dates: ISODate[] = [];
  for (let month = 0; ; month++) {
    const date = dayInMonth(after, month, day);
    if (date > until) return dates;
    if (date > after) dates.push(date);
  }
}
