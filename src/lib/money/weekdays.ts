import { addDays, type ISODate } from "./dates";
import type { MoneyState } from "./types";

/** 0 is Sunday. */
export const weekdayOf = (date: ISODate) => new Date(`${date}T00:00:00Z`).getUTCDay();

/**
 * The seven days a weekday can mean in a question about paying or being paid: the week that starts with the next dated payment.
 * Empty when nothing is dated, because then a weekday says nothing about which week.
 */
export function paymentWeek({ today, dated = [] }: Pick<MoneyState, "today" | "dated">): ISODate[] {
  const next = dated.map(({ date }) => date).filter((date) => date > today).sort()[0];
  return next ? Array.from({ length: 7 }, (_, i) => addDays(next, i)) : [];
}
