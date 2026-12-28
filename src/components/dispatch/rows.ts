import type { Order } from "../app/store";
import { isLanguage } from "@/i18n/languages";
import { checkUntil } from "./check";
import { addMonths, monthlyDates, type ISODate } from "@/lib/money/dates";
import { forecast, isBelowMinimum } from "@/lib/money/forecast";
import type { MoneyState } from "@/lib/money/types";

export type RowStatus = "today" | "onTime" | "clears" | "tooLow" | "held" | "missing";

export interface DispatchRow {
  id: string;
  date?: ISODate;
  /** Missing for the bank balance and for a paper, which the board names itself. */
  name?: string;
  /** Money out is below zero. */
  amount?: number;
  status: RowStatus;
  orderId?: string;
  paper?: Order["papers"][number]["kind"];
}

const ROWS = 5;
const MONTHS = 12;

/** The balance, then the next money moves in order. A held order is followed by the papers it waits for. */
export function dispatchRows(state: MoneyState, orders: Order[], payday: ISODate, count = ROWS): DispatchRow[] {
  const end = addMonths(state.today, MONTHS);
  const moves = [
    ...(state.dated ?? []),
    ...state.recurring.flatMap((bill) =>
      monthlyDates(state.today, bill.endsOn && bill.endsOn < end ? bill.endsOn : end, bill.day).map((date) => ({
        ...bill, id: `${bill.id}-${date}`, date, held: false,
      })),
    ),
  ]
    .filter(({ date }) => date > state.today && date <= end)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, count);
  const covered = checkUntil(state, payday).short === 0;
  const lows = new Map(forecast(state, { through: end }).map(({ date, low }) => [date, low]));

  const rows = moves.flatMap(({ id, name, date, direction, amount, held }): DispatchRow[] => {
    if (direction === "in") {
      const order = orders.find(({ paymentId }) => paymentId === id);
      const row = { id, name, date, amount, orderId: order?.id };
      if (!held) return [{ ...row, status: "onTime" }];
      const missing = order?.papers.filter(({ status }) => status === "missing") ?? [];
      return [
        { ...row, status: "held" },
        ...missing.map(({ kind }) => ({ id: `${id}-${kind}`, paper: kind, orderId: order?.id, status: "missing" as const })),
      ];
    }
    const status = isBelowMinimum(lows.get(date)!, state.minimumBalance) ? "tooLow" : date === payday && covered ? "clears" : "onTime";
    return [{ id, name, date, amount: -amount, status }];
  });
  return [{ id: "bank", date: state.today, amount: state.balance, status: "today" } satisfies DispatchRow, ...rows].slice(0, count);
}

/** The last payment going out: in the sample, payroll. */
export function usualPayday(state: MoneyState): ISODate | undefined {
  return (state.dated ?? [])
    .filter(({ direction, date }) => direction === "out" && date > state.today)
    .map(({ date }) => date)
    .sort()
    .at(-1);
}

/** What to remind an order's buyer about: money still to come in under this plan. Null when there is none. */
export function reminderFor({ paymentId, buyerLanguage }: Order, state: MoneyState) {
  const payment = state.dated?.find(({ id }) => id === paymentId);
  // Anything dated today or earlier is already in the balance, so it has been paid.
  if (!payment || payment.direction !== "in" || payment.amount <= 0 || payment.date <= state.today) return null;
  return isLanguage(buyerLanguage) ? { amount: payment.amount, dueDate: payment.date, language: buyerLanguage } : null;
}
