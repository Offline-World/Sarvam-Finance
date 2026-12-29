import type { ISODate } from "./dates";
import { forecast, isBelowMinimum } from "./forecast";
import type { Dated, MoneyState } from "./types";

export interface DayCheck {
  date: ISODate;
  /** What is left after everything due that day, before anything that comes in. */
  left: number;
  /** How far that is below the minimum. 0 when it isn't. */
  short: number;
}

/** Whether everything due on one day can be paid. */
export function checkDay(state: MoneyState, date: ISODate): DayCheck {
  const day = forecast(state, { through: date }).find((one) => one.date === date);
  if (!day) throw new Error(`${date} is before today (${state.today})`);
  return { date, left: day.low, short: Math.max(0, state.minimumBalance - day.low) };
}

/** The first day that drops below the minimum, or null when none does. */
export function firstShortDay(state: MoneyState, through: ISODate): DayCheck | null {
  const day = forecast(state, { through }).find(({ low }) => isBelowMinimum(low, state.minimumBalance));
  return day ? { date: day.date, left: day.low, short: state.minimumBalance - day.low } : null;
}

/** The same money with one dated payment changed: later, smaller, or no longer held. */
export function withDated(state: MoneyState, id: string, change: Partial<Pick<Dated, "amount" | "date" | "held">>): MoneyState {
  if (!state.dated?.some((item) => item.id === id)) throw new Error(`No dated payment has the ID "${id}"`);
  return { ...state, dated: state.dated.map((item) => (item.id === id ? { ...item, ...change } : item)) };
}

/** Staff are always paid in full, so nothing may suggest paying them less or later. */
export const isStaffPay = ({ id }: Pick<Dated, "id">): boolean => id === "payroll";

/** The most that can go out for one payment and still keep the minimum on every day from the payment through `date`. */
export function mostToPay(state: MoneyState, id: string, date: ISODate): number {
  const item = state.dated?.find((one) => one.id === id && one.direction === "out");
  if (!item) throw new Error(`No outgoing payment has the ID "${id}"`);
  if (item.date > date) return item.amount;
  if (date < state.today) throw new Error(`${date} is before today (${state.today})`);
  const worstShort = forecast(state, { through: date })
    .filter((day) => day.date >= item.date)
    .reduce((max, day) => Math.max(max, state.minimumBalance - day.low), 0);
  return Math.max(0, item.amount - worstShort);
}
