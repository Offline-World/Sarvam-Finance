import { addDays, addMonths, monthlyDates, type ISODate } from "@/lib/money/dates";
import { checkDay } from "@/lib/money/dispatch";
import { forecast, isBelowMinimum } from "@/lib/money/forecast";
import { comparePurchase, type PurchaseRequest } from "@/lib/money/purchase";
import { BUSINESS_PAYROLL_DATE } from "@/lib/money/samples";
import type { MoneyState } from "@/lib/money/types";

export type MoveStatus = "today" | "onTime" | "tight" | "tooLow" | "held" | "best";

export interface BoardMove {
  id: string;
  date: ISODate;
  /** Null for the first row, the money already in the bank, and for a payment that was asked about. */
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

/** A small board still has to show the trouble, so the bank and every row in trouble come first. */
export function fitRows(moves: BoardMove[], count: number): BoardMove[] {
  const rank = (move: BoardMove) => (move.status === "today" ? 0 : move.status === "tooLow" || move.status === "held" ? 1 : 2);
  const kept = new Set([...moves].sort((a, b) => rank(a) - rank(b)).slice(0, count));
  return moves.filter((move) => kept.has(move));
}

/** What a question about buying something puts on the board: the bank, the day they asked about, and the best day to pay. */
export function purchaseMoves(state: MoneyState, request: PurchaseRequest): BoardMove[] {
  const options = comparePurchase(state, request);
  const paidOn = (option: (typeof options)[number]) => option.payments[0].date;
  const asked = options.find((option) => paidOn(option) === (request.payOn ?? state.today));
  // They come best first, but the first one is only worth waiting for if it is safe.
  const best = options[0].safe ? options[0] : undefined;
  const rows = [...new Set([asked, best])].filter((option) => option !== undefined)
    .sort((a, b) => paidOn(a).localeCompare(paidOn(b)));
  return [
    { id: "bank", date: state.today, name: null, amount: state.balance, status: "today" },
    ...rows.map((option): BoardMove => ({
      id: option.kind,
      date: paidOn(option),
      name: null,
      amount: -option.payments[0].amount,
      status: option === best ? "best" : option.safe ? "onTime" : "tooLow",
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

/** Platform 1's sentence: whether the phone is safe on that day, and how late it makes the latest goal. */
export function phoneAnswer(state: MoneyState) {
  const onDate = comparePurchase(state, { price: PHONE_PRICE, payOn: PHONE_ON }).find((option) => option.kind === "onDate");
  if (!onDate) throw new Error("The phone has no pay-on-the-day option");
  return { safe: onDate.safe, days: Math.max(0, ...onDate.goalDelays.map((goal) => goal.days ?? 0)) };
}

/** Platform 3: what is left once Friday's payroll has gone, and what is being held back. */
export function payrollAnswer(state: MoneyState) {
  const held = (state.dated ?? []).filter((item) => item.direction === "in" && item.held);
  return { ...checkDay(state, BUSINESS_PAYROLL_DATE), held: held.reduce((sum, item) => sum + item.amount, 0) };
}
