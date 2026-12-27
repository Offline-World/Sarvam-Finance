import type { ISODate } from "@/lib/money/dates";
import { checkDay, firstShortDay, type DayCheck } from "@/lib/money/dispatch";
import type { MoneyState } from "@/lib/money/types";

/** The first day up to payday that can't be covered. Payday itself when every day can. Later income never hides an earlier gap. */
export function checkUntil(state: MoneyState, payday: ISODate): DayCheck {
  return firstShortDay(state, payday) ?? checkDay(state, payday);
}
