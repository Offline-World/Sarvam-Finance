import { addDays, addMonths, dayInMonth, daysBetween, type ISODate } from "@/lib/money/dates";
import { forecastSaving } from "@/lib/money/goals";
import type { MoneyState } from "@/lib/money/types";
import type { AppState } from "./store";

export interface CalendarItem {
  name: string;
  amount: number;
  kind: "in" | "out" | "saved";
  from: "bill" | "logged" | "usual" | "unplanned" | "plan";
}

export interface CalendarDay {
  date: ISODate;
  items: CalendarItem[];
  in: number;
  out: number;
  saved: number;
}

interface Names {
  category: (id: string) => string;
  unplanned: string;
  saved: string;
}

/**
 * Every rupee in and out for one month, starting on its first day.
 * Up to today it shows logged spending and bills. After today it uses the same rules as the forecast.
 * A day before a bill was changed keeps the bill as it was then.
 * With dated income, such as weekly payouts, only what was logged is shown up to today: there is no
 * record of earlier income, so earlier bills would be set against nothing.
 */
export function calendarMonth(first: ISODate, app: AppState, state: MoneyState, names: Names): CalendarDay[] {
  const transfers = new Map(forecastSaving(state).transfers.map(({ date, amount }) => [date, amount]));

  const hasDatedIncome = state.dated?.some((one) => one.direction === "in") ?? false;

  return Array.from({ length: daysBetween(first, addMonths(first, 1)) }, (_, i) => {
    const date = addDays(first, i);
    const past = date <= state.today;
    const items: CalendarItem[] = [];

    // What happened before someone set up their numbers isn't known, so only what they logged is shown.
    // A month's money in and money out must also cover the same days.
    const unknown = hasDatedIncome ? past : app.mode === "own" && date < app.core.today;
    const billsThen = app.billsBefore?.find(({ through }) => date <= through)?.recurring;
    for (const bill of unknown ? [] : (billsThen ?? (past ? app.core : state).recurring)) {
      const due = dayInMonth(first, 0, bill.day) === date && (!bill.endsOn || date <= bill.endsOn);
      if (due) items.push({ name: bill.name, amount: bill.amount, kind: bill.direction, from: "bill" });
    }
    for (const one of unknown ? [] : (past ? app.core : state).dated ?? []) {
      if (one.date !== date || (one.held && one.direction === "in")) continue;
      items.push({ name: one.name, amount: one.amount, kind: one.direction, from: "bill" });
    }

    // A plan chosen later doesn't change what was moved before it.
    const then = app.savingBefore?.find(({ through }) => date <= through) ?? app.core;
    const savedToday = !unknown && dayInMonth(first, 0, then.savingDay) === date ? then.monthlySaving : 0;
    const saved = past ? savedToday : (transfers.get(date) ?? 0);
    if (saved > 0) items.push({ name: names.saved, amount: saved, kind: "saved", from: "plan" });

    if (past) {
      for (const entry of app.entries)
        if (entry.date === date)
          items.push({
            name: names.category(entry.category),
            amount: entry.amount,
            kind: entry.direction,
            from: "logged",
          });
      for (const payment of app.paid)
        if (payment.date === date)
          items.push({ name: names.unplanned, amount: payment.amount, kind: "out", from: "unplanned" });
    } else {
      for (const habit of state.habits)
        if (habit.perDay > 0) items.push({ name: habit.name, amount: habit.perDay, kind: "out", from: "usual" });
    }

    const sum = (kind: CalendarItem["kind"]) =>
      items.filter((item) => item.kind === kind).reduce((total, item) => total + item.amount, 0);
    return { date, items, in: sum("in"), out: sum("out"), saved: sum("saved") };
  });
}
