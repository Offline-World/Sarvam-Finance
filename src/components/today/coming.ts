import { addMonths, monthlyDates, type ISODate } from "@/lib/money/dates";
import { forecastSaving } from "@/lib/money/goals";
import type { MoneyState } from "@/lib/money/types";
import type { AppView } from "../app/use-app";

/** "8 January". Everything on this page is within a year, so the year would only add length. */
export const dayName = ({ date }: AppView, on: ISODate) => date(on, { day: "numeric", month: "long" });

export interface Coming {
  id: string;
  date: ISODate;
  /** Missing for the monthly transfer to the reserve and goals, which the page names itself. */
  name?: string;
  direction: "in" | "out";
  amount: number;
  /** Money that isn't counted yet, because something is stopping it. */
  held?: boolean;
}

/** The next money in and out after today, from the same rules as the forecast. On one day, what goes out comes first. */
export function comingUp(state: MoneyState, count: number): Coming[] {
  const { today } = state;
  const end = addMonths(today, 12);
  const monthly = state.recurring.flatMap(({ id, name, direction, amount, day, endsOn }) =>
    monthlyDates(today, endsOn && endsOn < end ? endsOn : end, day).map((date): Coming => ({ id: `${id}-${date}`, date, name, direction, amount })));
  const saving = forecastSaving(state).transfers.map(({ date, amount }): Coming => ({ id: `saving-${date}`, date, direction: "out", amount }));
  return [...monthly, ...(state.dated ?? []), ...saving]
    .filter(({ date, amount }) => date > today && date <= end && amount > 0)
    .sort((a, b) => a.date.localeCompare(b.date) || Number(a.direction === "in") - Number(b.direction === "in"))
    .slice(0, count);
}
