import { addMonths, type ISODate } from "./dates";
import { checkDay, firstShortDay, isStaffPay, mostToPay, withDated, type DayCheck } from "./dispatch";
import { forecast, HORIZON_MONTHS } from "./forecast";
import type { Dated, MoneyState } from "./types";

/** A type, not an interface, so it can be read from a card's unnamed inputs. */
export type DispatchRequest = {
  /** The day the money has to last to, such as payday. */
  date: ISODate;
  /** `released` is true when held money gets paid. */
  changes?: { id: string; date?: ISODate; amount?: number; released?: boolean }[];
};

export interface DispatchFacts {
  before: DayCheck;
  after: DayCheck | null;
  shortEarlier: DayCheck | null;
  changedDays: { date: ISODate; endBalance: number }[];
  held: { id: string; name: string; amount: number }[];
  /** Held money the change counts as paid. The answer only holds once whatever is holding it up is settled. */
  onlyIfReleased: string[];
  /** Staff pay through `mostToPayKeepsThrough`. It is never offered as something to lower. */
  payInFull: string[];
  /** Alternatives, never a set: each `amount` holds only while the payments in `whilePayingInFull` go out whole. */
  mostToPayIfOnlyOneIsLowered: { id: string; name: string; planned: number; amount: number; whilePayingInFull: { name: string; amount: number }[] }[];
  mostToPayKeepsThrough: ISODate;
}

export type DispatchAnswer =
  | { status: "ok"; facts: DispatchFacts }
  | { status: "needs_input" | "not_found"; field: string; message: string };

function refuse(field: string, message: string): DispatchAnswer {
  return { status: "needs_input", field, message };
}

/** Whether the dated payments due by a day can be made, as planned and after changes. Used by the assistant's tool and by Ask without AI. */
export function dispatchCheck(state: MoneyState, { date: day, changes = [] }: DispatchRequest): DispatchAnswer {
  const last = addMonths(state.today, HORIZON_MONTHS);
  if (day < state.today || day > last) {
    return refuse("date", `Today is ${state.today}. Use a day from today to ${HORIZON_MONTHS} months ahead.`);
  }

  let changed = state;
  const moved: Dated[] = [];
  for (const { id, date, amount, released } of changes) {
    const item = changed.dated?.find((one) => one.id === id);
    if (!item) return { status: "not_found", field: "changes", message: `No dated payment has the ID "${id}". Use the IDs from the list you were given.` };
    if (date === undefined && amount === undefined && released === undefined) {
      return refuse("changes", `The change to "${id}" is empty. Give a date, an amount or released.`);
    }
    // Money dated today or earlier counts as already in the balance, so it would vanish from the forecast.
    const newDate = date ?? item.date;
    if (newDate <= state.today || (date !== undefined && date > last)) {
      return refuse("changes", `Today is ${state.today}. Give "${id}" a date after today, at most ${HORIZON_MONTHS} months ahead.`);
    }
    changed = withDated(changed, id, {
      date: newDate,
      ...(amount !== undefined && { amount }),
      ...(released !== undefined && { held: !released }),
    });
    moved.push(changed.dated!.find((one) => one.id === id)!);
  }

  const shortFirst = firstShortDay(changed, day);
  const days = [...new Set(moved.map((item) => item.date))].sort();
  const balances = days.length ? forecast(changed, { through: days.at(-1) }) : [];

  // Paying the supplier in full on Thursday looks fine until payroll on Friday, so the later payments count too.
  const outgoing = (changed.dated ?? []).filter((item) => item.direction === "out" && item.date > state.today);
  const keepsThrough = outgoing.reduce((latest, item) => (item.date > latest ? item.date : latest), day);

  return {
    status: "ok",
    facts: {
      before: checkDay(state, day),
      after: changes.length ? checkDay(changed, day) : null,
      shortEarlier: shortFirst && shortFirst.date < day ? shortFirst : null,
      changedDays: days.map((date) => ({ date, endBalance: balances.find((one) => one.date === date)!.balance })),
      held: (state.dated ?? []).filter((item) => item.held && item.direction === "in")
        .map(({ id, name, amount }) => ({ id, name, amount })),
      onlyIfReleased: moved.filter((item) => !item.held && state.dated!.find((one) => one.id === item.id)!.held).map(({ name }) => name),
      payInFull: outgoing.filter(isStaffPay).map(({ name }) => name),
      mostToPayIfOnlyOneIsLowered: outgoing
        .filter((item) => item.date <= day && !isStaffPay(item))
        .sort((a, b) => a.date.localeCompare(b.date))
        .map(({ id, name }) => {
          // The most it can be is worked out against its planned amount, not a smaller one being tried.
          const planned = state.dated!.find((item) => item.id === id)!.amount;
          return {
            id, name, planned,
            amount: mostToPay(withDated(changed, id, { amount: planned }), id, keepsThrough),
            whilePayingInFull: outgoing.filter((other) => other.id !== id).map((other) => ({ name: other.name, amount: other.amount })),
          };
        }),
      mostToPayKeepsThrough: keepsThrough,
    },
  };
}
