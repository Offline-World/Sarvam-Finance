import { addMonths, dateRange, daysBetween, monthlyDates, type ISODate } from "./dates";
import { forecastSaving } from "./goals";
import type { Cut, MoneyState, Payment } from "./types";

export const HORIZON_MONTHS = 12;
// Daily averages can leave floating-point noise even when a balance is an exact rupee.
const TOLERANCE = 0.000001;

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
  /** Last day of a particular check, inclusive. */
  through?: ISODate;
  /** Skip this many monthly transfers to the reserve and goals. */
  pausedMonths?: number;
  /** Skip this many monthly paydays and pause dated income for this many months. */
  monthsWithoutIncome?: number;
}

/** Daily balances from today through the requested horizon and all supplied payments. */
export function forecast(state: MoneyState, options: ForecastOptions = {}): Day[] {
  const { payments = [], cuts = [], pausedMonths = 0, monthsWithoutIncome = 0, through } = options;
  const early = payments.find((payment) => payment.date < state.today);
  if (early) throw new Error(`Payment on ${early.date} is before today (${state.today})`);

  const lastNeeded = [through ?? addMonths(state.today, Math.max(HORIZON_MONTHS, pausedMonths)), ...payments.map((p) => p.date)]
    .reduce((latest, date) => (date > latest ? date : latest));
  const length = daysBetween(state.today, lastNeeded) + 1;
  if (length < 1) throw new Error(`Forecast ends before today (${state.today})`);
  const dates = dateRange(state.today, length);
  const end = dates[length - 1];
  const income = new Array<number>(length).fill(0);
  const spending = new Array<number>(length).fill(0);
  const cutById = new Map(cuts.map((cut) => [cut.id, cut]));

  for (const item of state.recurring) {
    const amount = remaining(item.amount, item.minAmount, cutById.get(item.id));
    const until = item.endsOn && item.endsOn < end ? item.endsOn : end;
    const target = item.direction === "in" ? income : spending;
    const dates = monthlyDates(state.today, until, item.day);
    for (const date of item.direction === "in" ? dates.slice(monthsWithoutIncome) : dates) target[daysBetween(state.today, date)] += amount;
  }
  const datedIncomeResumes = addMonths(state.today, monthsWithoutIncome);
  for (const { direction, date, amount, held } of state.dated ?? []) {
    // Anything dated today or earlier is already in the balance.
    if (date <= state.today || date > end) continue;
    if (direction === "in" && (held || date < datedIncomeResumes)) continue;
    (direction === "in" ? income : spending)[daysBetween(state.today, date)] += amount;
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
  return !isBelowMinimum(lowestPoint(days).low, state.minimumBalance);
}

export function isBelowMinimum(balance: number, minimumBalance: number): boolean {
  return balance < minimumBalance - TOLERANCE;
}

export function wholeRupeeHeadroom(balance: number, minimumBalance: number): number {
  return Math.max(0, Math.floor(balance - minimumBalance + TOLERANCE));
}

/** The most that can be paid on `on` without the balance ever dropping below the minimum. */
export function spareMoney(state: MoneyState, on: ISODate = state.today, options: ForecastOptions = {}): number {
  const days = forecast(state, options).filter((day) => day.date >= on);
  if (days.length === 0) throw new Error(`${on} is beyond the forecast`);
  return wholeRupeeHeadroom(lowestPoint(days).low, state.minimumBalance);
}

/** First date within the horizon when the full amount can be paid safely, or null. */
export function earliestSafeDate(
  state: MoneyState,
  amount: number,
  options: ForecastOptions = {},
  safeThrough?: (paymentDate: ISODate) => ISODate,
): ISODate | null {
  const lastDate = addMonths(state.today, HORIZON_MONTHS);
  const end = (date: ISODate) => safeThrough?.(date) ?? options.through ?? lastDate;
  const days = forecast(state, { ...options, through: end(lastDate) });
  const minima: number[] = [];
  let head = 0;
  let next = 0;
  for (let start = 0; days[start] && days[start].date <= lastDate; start++) {
    const through = end(days[start].date);
    while (head < minima.length && minima[head] < start) head++;
    // Track the minimum of each overlapping window without replaying the forecast.
    while (next < days.length && days[next].date <= through) {
      while (minima.length > head && days[minima[minima.length - 1]].low >= days[next].low) minima.pop();
      minima.push(next++);
    }
    if (minima.length > head && !isBelowMinimum(days[minima[head]].low - amount, state.minimumBalance)) {
      return days[start].date;
    }
  }
  return null;
}
