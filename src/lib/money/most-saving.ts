import { addMonths } from "./dates";
import { forecast, isSafe } from "./forecast";
import { savingWithoutGoal } from "./goals";
import { monthlySurplus } from "./savings";
import type { MoneyState } from "./types";

/** A year alone would allow an amount that slowly drains the balance and only fails later. */
const MONTHS_CHECKED = 24;
/** Amounts people would really set, not ₹18,208. */
const STEP = 100;

/** The most that can be saved every month without ever going below the minimum, or 0 when nothing is safe. */
export function mostSaving(state: MoneyState): number {
  const through = addMonths(state.today, MONTHS_CHECKED);
  const safe = (steps: number) => {
    const tried = { ...state, monthlySaving: steps * STEP };
    return isSafe(tried, forecast(tried, { through, payments: savingWithoutGoal(tried, through) }));
  };
  // Saving more never leaves more in the balance on any day, so the answer can be found by halving.
  let low = 0;
  let high = Math.max(0, Math.floor(monthlySurplus(state) / STEP));
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (safe(middle)) low = middle;
    else high = middle - 1;
  }
  return low * STEP;
}
