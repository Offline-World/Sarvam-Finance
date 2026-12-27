import { addDays, daysBetween, type ISODate } from "./dates";
import type { Dated } from "./types";

/** What a weekly payout statement adds up: earnings and extras, less what was taken out. */
export interface PayoutParts {
  gross: number | null;
  incentives: number | null;
  deductions: number | null;
  net: number | null;
}

/**
 * Whether the parts don't add up to the net payout, allowing ₹1 for rounding.
 * Without gross or net there is nothing to check. A part that isn't on the paper adds nothing.
 */
export function partsDiffer({ gross, incentives, deductions, net }: PayoutParts): boolean {
  if (gross === null || net === null) return false;
  return Math.abs(gross + (incentives ?? 0) - (deductions ?? 0) - net) > 1.000001;
}

/** A week ends on or after the day it starts, and covers at most 7 days. */
export function isWeek(start: ISODate, end: ISODate): boolean {
  const length = daysBetween(start, end);
  return length >= 0 && length <= 6;
}

export interface PayoutWeek {
  start: ISODate;
  end: ISODate;
  paidOn?: ISODate;
}

export type PayoutDue =
  /** Its money has been paid, or the week is over and the paper gives no payout date, so the balance already holds it. */
  | { kind: "paid" }
  /** No payout fits the week, or more than one does. */
  | { kind: "none" }
  | { kind: "due"; payment: Dated };

/**
 * The payout in the plan that is due for this week: the one on the paper's payout date,
 * or else the only one after the week's first day and no later than its last day or payout date.
 */
export function payoutDue(dated: Dated[], { start, end, paidOn }: PayoutWeek, today: ISODate): PayoutDue {
  if ((paidOn ?? addDays(end, 1)) <= today) return { kind: "paid" };
  const income = dated.filter(({ direction }) => direction === "in");
  let fits = income.filter(({ date }) => date === paidOn);
  if (fits.length === 0) {
    const last = paidOn && paidOn > end ? paidOn : end;
    fits = income.filter(({ date }) => date > start && date <= last);
  }
  if (fits.length !== 1) return { kind: "none" };
  return fits[0].date <= today ? { kind: "paid" } : { kind: "due", payment: fits[0] };
}
