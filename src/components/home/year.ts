import { addDays, type ISODate } from "@/lib/money/dates";
import { forecast, isBelowMinimum } from "@/lib/money/forecast";
import { comparePurchase } from "@/lib/money/purchase";
import type { MoneyState } from "@/lib/money/types";

export const YEAR_DAYS = 366;
/** What the front page asks about. */
export const PHONE = { price: 40_000, emi: { months: 12, perMonth: 3_700, payToday: 0 } };
/** What one coin in the picture stands for. */
export const COIN_RUPEES = 1_000;
const MOST_PAUSED = 12;

export interface YearAfter {
  date: ISODate;
  /** Each day's lowest balance, less the minimum. Below zero means that day isn't safe. */
  gaps: number[];
  daysUnder: number;
  /** Months of goal savings to pause, when that is what makes it safe. */
  paused: number;
}

/** Every day of the next year if `price` is paid in full on one of them. */
export function yearAfter(state: MoneyState, price: number, index: number): YearAfter {
  const date = addDays(state.today, index);
  const withPause = (paused: number): YearAfter => {
    const days = forecast(state, { payments: [{ date, amount: price }], pausedMonths: paused }).slice(0, YEAR_DAYS);
    return {
      date,
      gaps: days.map((day) => day.low - state.minimumBalance),
      daysUnder: days.filter((day) => isBelowMinimum(day.low, state.minimumBalance)).length,
      paused,
    };
  };
  const plain = withPause(0);
  if (plain.daysUnder === 0) return plain;
  for (let paused = 1; paused <= MOST_PAUSED; paused++) {
    const year = withPause(paused);
    if (year.daysUnder === 0) return year;
  }
  return plain;
}

/** The day Ask recommends for paying the full price, or null when no day is safe. */
export function bestDay(state: MoneyState, price: number): ISODate | null {
  const [best] = comparePurchase(state, { price, allowCuts: false });
  return best.safe ? best.payments[0].date : null;
}
