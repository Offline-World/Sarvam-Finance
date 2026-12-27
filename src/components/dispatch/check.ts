import type { ISODate } from "@/lib/money/dates";
import { checkDay, firstShortDay, mostToPay, type DayCheck } from "@/lib/money/dispatch";
import { forecast, lowestPoint } from "@/lib/money/forecast";
import type { MoneyState } from "@/lib/money/types";

/** The first day up to payday that can't be covered. Payday itself when every day can. Later income never hides an earlier gap. */
export function checkUntil(state: MoneyState, payday: ISODate): DayCheck {
  return firstShortDay(state, payday) ?? checkDay(state, payday);
}

/** The most that can go out for one payment and keep the minimum on every day from then to payday. */
export function mostUntil(state: MoneyState, id: string, payday: ISODate): number {
  const from = state.dated?.find((item) => item.id === id)?.date;
  const days = forecast(state, { through: payday }).filter(({ date }) => from !== undefined && date >= from);
  return mostToPay(state, id, days.length > 0 ? lowestPoint(days).date : payday);
}
