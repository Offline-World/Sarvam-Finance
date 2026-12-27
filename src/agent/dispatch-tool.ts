import "server-only";
import { z } from "zod";
import { addMonths } from "../lib/money/dates";
import { checkDay, firstShortDay, mostToPay, withDated } from "../lib/money/dispatch";
import { forecast, HORIZON_MONTHS } from "../lib/money/forecast";
import type { Dated, MoneyState } from "../lib/money/types";

const date = z.iso.date();
const id = z.string().min(1).max(100);
const money = z.number();

const input = z.strictObject({
  date: date.describe("The day the money has to last to, such as payday. YYYY-MM-DD."),
  changes: z.array(z.strictObject({
    id: id.describe("The ID of a dated payment."),
    date: date.optional().describe("Its new day, YYYY-MM-DD."),
    amount: money.positive().optional().describe("Its new amount."),
    released: z.boolean().optional().describe("true when held money gets paid, such as \"the buyer pays\"."),
  })).max(5).optional(),
});

const dayCheck = z.object({ date, left: money, short: money });
const facts = z.object({
  before: dayCheck,
  after: dayCheck.nullable(),
  shortEarlier: dayCheck.nullable(),
  changedDays: z.array(z.object({ date, endBalance: money })),
  held: z.array(z.object({ id, name: z.string(), amount: money })),
  mostToPay: z.array(z.object({ id, name: z.string(), planned: money, amount: money })),
  mostToPayKeepsThrough: date,
});

type Answer =
  | { status: "ok"; facts: z.input<typeof facts> }
  | { status: "needs_input" | "not_found"; field: string; message: string };

function refuse(field: string, message: string): Answer {
  return { status: "needs_input", field, message };
}

function run(state: MoneyState, { date: day, changes = [] }: z.output<typeof input>): Answer {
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
      mostToPay: outgoing
        .filter((item) => item.date <= day)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map(({ id, name }) => {
          // The most it can be is worked out against its planned amount, not a smaller one being tried.
          const planned = state.dated!.find((item) => item.id === id)!.amount;
          return { id, name, planned, amount: mostToPay(withDated(changed, id, { amount: planned }), id, keepsThrough) };
        }),
      mostToPayKeepsThrough: keepsThrough,
    },
  };
}

export const checkDispatch = {
  description: [
    "Checks whether the dated payments due by a day, such as staff pay, can be made while keeping the minimum balance, also when a payment comes later, changes or stops being held.",
    "Returns before (the plan as it is) and after (with the changes, or null): left is the money after everything due that day and before anything that comes in, short is how far below the minimum that is.",
    "Also returns shortEarlier (an earlier day that already drops below), changedDays (the balance at the end of each changed payment's day), held money that isn't counted, and mostToPay: for each payment going out, the most it can be if only that one is lowered, so that every payment through mostToPayKeepsThrough can still be made. Never say more than this can be paid, even if one day alone looks clear.",
    "Examples: \"Can I pay everyone Friday?\", \"What if the buyer pays Monday?\" (that payment's new date and released true), \"What can I pay the supplier now?\" (date is payday).",
    "Send days like \"Monday\" or \"Friday\" as YYYY-MM-DD. If you don't know the payday, call get_overview first.",
    "Not for buying something (check_purchase), for why a balance changes (explain_balance), or for monthly bills and income (what_if).",
  ].join(" "),
  effect: "preview" as const,
  input,
  facts,
  run,
};
