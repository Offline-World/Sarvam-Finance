import { addMonths, dateRange, daysBetween, monthlyDates, type ISODate } from "./dates";
import { forecastSaving } from "./goals";
import type { Cut, MoneyState, Payment } from "./types";

export const HORIZON_MONTHS = 12;
/** Extra days past the horizon, so a date near the end is still tested against the next bills. */
const LOOKAHEAD_DAYS = 62;
const TOLERANCE = 0.01;

export interface Day {
  date: ISODate;
  /** Balance after the day's payments but before its income: the tightest moment. */
  low: number;
  /** Balance at the end of the day. */
  balance: number;
}

export interface ForecastOptions {
  payments?: Payment[];
  cuts?: Cut[];
  /** Skip this many monthly transfers to the reserve and goals. */
  pausedMonths?: number;
}

/** Daily balances from today, for at least 12 months and always past the last payment. */
export function forecast(state: MoneyState, options: ForecastOptions = {}): Day[] {
  const { payments = [], cuts = [], pausedMonths = 0 } = options;
  const early = payments.find((payment) => payment.date < state.today);
  if (early) throw new Error(`Payment on ${early.date} is before today (${state.today})`);

  const lastNeeded = [addMonths(state.today, Math.max(HORIZON_MONTHS, pausedMonths)), ...payments.map((p) => p.date)]
    .reduce((latest, date) => (date > latest ? date : latest));
  const length = daysBetween(state.today, lastNeeded) + LOOKAHEAD_DAYS + 1;
  const dates = dateRange(state.today, length);
  const end = dates[length - 1];
  const income = new Array<number>(length).fill(0);
  const spending = new Array<number>(length).fill(0);
  const cutById = new Map(cuts.map((cut) => [cut.id, cut]));

  for (const item of state.recurring) {
    const amount = remaining(item.amount, item.minAmount, cutById.get(item.id));
    const until = item.endsOn && item.endsOn < end ? item.endsOn : end;
    const target = item.direction === "in" ? income : spending;
    for (const date of monthlyDates(state.today, until, item.day)) target[daysBetween(state.today, date)] += amount;
  }
  const perDay = state.habits.reduce(
    (sum, habit) => sum + remaining(habit.perDay, habit.minPerDay, cutById.get(habit.id)), 0);
  for (let i = 1; i < length; i++) spending[i] += perDay;
  for (const { date, amount } of [...forecastSaving(state, { pausedMonths }).transfers, ...payments]) {
    const i = daysBetween(state.today, date);
    if (i < length) spending[i] += amount;
  }

  let balance = state.balance;
  return income.map((incoming, i) => {
    const low = balance - spending[i];
    balance = low + incoming;
    return { date: dates[i], low, balance };
  });
}

function remaining(amount: number, minimum: number | undefined, cut: Cut | undefined): number {
  if (!cut) return amount;
  if (cut.kind === "stop") return 0;
  if (minimum === undefined) throw new Error(`"${cut.name}" has no minimum to reduce to`);
  return minimum;
}

export function lowestPoint(days: Day[]): Day {
  return days.reduce((lowest, day) => (day.low < lowest.low ? day : lowest));
}

export function isSafe(state: MoneyState, days: Day[]): boolean {
  return lowestPoint(days).low >= state.minimumBalance - TOLERANCE;
}

/** The most that can be paid on `on` without the balance ever dropping below the minimum. */
export function spareMoney(state: MoneyState, on: ISODate = state.today, options: ForecastOptions = {}): number {
  const days = forecast(state, options).filter((day) => day.date >= on);
  if (days.length === 0) throw new Error(`${on} is beyond the forecast`);
  return Math.max(0, Math.floor(lowestPoint(days).low - state.minimumBalance));
}

/** First date within the horizon when the full amount can be paid safely, or null. */
export function earliestSafeDate(state: MoneyState, amount: number, options: ForecastOptions = {}): ISODate | null {
  const days = forecast(state, options);
  const lastDate = addMonths(state.today, HORIZON_MONTHS);
  let lowestAfter = Infinity;
  let earliest: ISODate | null = null;
  for (let i = days.length - 1; i >= 0; i--) {
    lowestAfter = Math.min(lowestAfter, days[i].low);
    if (lowestAfter - amount < state.minimumBalance - TOLERANCE) break;
    if (days[i].date <= lastDate) earliest = days[i].date;
  }
  return earliest;
}
