import { addDays, addMonths, monthlyDates, type ISODate } from "@/lib/money/dates";
import { forecast, isBelowMinimum } from "@/lib/money/forecast";
import { comparePurchase } from "@/lib/money/purchase";
import type { MoneyState } from "@/lib/money/types";

export type MoveStatus = "today" | "onTime" | "tight" | "tooLow" | "held" | "best";

export interface BoardMove {
  id: string;
  date: ISODate;
  /** Null for the first row, the money already in the bank. */
  name: string | null;
  /** Negative when money goes out. */
  amount: number;
  status: MoveStatus;
}

/** A day that leaves less than a quarter above the minimum is close to it. */
const TIGHT = 1.25;
/** The phone the Me platform asks about, after the February salary. */
export const PHONE_ON: ISODate = "2027-02-03";
export const PHONE_PRICE = 40_000;

/** The money in the bank today, then what moves it next, soonest first. */
export function boardMoves(state: MoneyState, count: number): BoardMove[] {
  const until = addMonths(state.today, 2);
  const monthly = state.recurring.flatMap((item) =>
    monthlyDates(state.today, item.endsOn && item.endsOn < until ? item.endsOn : until, item.day)
      .map((date) => ({ id: `${item.id}:${date}`, date, name: item.name, direction: item.direction, amount: item.amount, held: false })));
  const once = (state.dated ?? []).filter((item) => item.date > state.today);
  const moves = [...monthly, ...once].sort((a, b) => a.date.localeCompare(b.date)).slice(0, count - 1);

  const days = forecast(state, { through: moves.at(-1)?.date ?? state.today });
  const statusOn = (date: ISODate): MoveStatus => {
    const { low } = days.find((day) => day.date === date)!;
    if (isBelowMinimum(low, state.minimumBalance)) return "tooLow";
    return low < state.minimumBalance * TIGHT ? "tight" : "onTime";
  };

  return [
    { id: "bank", date: state.today, name: null, amount: state.balance, status: "today" },
    ...moves.map(({ id, date, name, direction, amount, held }): BoardMove => ({
      id,
      date,
      name,
      amount: direction === "in" ? amount : -amount,
      status: direction === "out" ? statusOn(date) : held ? "held" : "onTime",
    })),
  ];
}

/** Each day's lowest balance for a year, if the phone is paid for on this day and saving carries on as before. */
export function yearAfterPhone(state: MoneyState, payOn: ISODate = state.today): number[] {
  return forecast(state, { through: addDays(state.today, 364), payments: [{ date: payOn, amount: PHONE_PRICE }] })
    .map((day) => day.low);
}

/** The first day the phone can be paid for without any day falling below the minimum, saving as before. */
export function phoneBestDay(state: MoneyState): ISODate {
  const wait = comparePurchase(state, { price: PHONE_PRICE }).find((option) => option.kind === "wait");
  if (!wait?.safe) throw new Error("The phone has no safe day to wait for");
  return wait.payments[0].date;
}

/** Whether the phone is safe on that day, and how late it makes the latest goal. */
export function phoneAnswer(state: MoneyState) {
  const onDate = comparePurchase(state, { price: PHONE_PRICE, payOn: PHONE_ON }).find((option) => option.kind === "onDate");
  if (!onDate) throw new Error("The phone has no pay-on-the-day option");
  return { safe: onDate.safe, days: Math.max(0, ...onDate.goalDelays.map((goal) => goal.days ?? 0)) };
}
