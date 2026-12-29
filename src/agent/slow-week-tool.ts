import "server-only";
import { z } from "zod";
import { slowWeekCheck } from "../lib/money/slow-week-check";
import type { MoneyState } from "../lib/money/types";

const date = z.iso.date();
const money = z.number();
const dayCheck = z.object({ date, left: money, short: money });

const input = z.strictObject({
  drop: money.positive().optional().describe("How much LESS than usual they earn that week, only if they said it that way, such as \"I earned 1,000 less\"."),
  earned: money.nonnegative().optional().describe("The whole amount they got or will get that week, such as 3000 for \"I only got 3,000\". Never a cut."),
}).refine(({ drop, earned }) => drop === undefined || earned === undefined, "Give drop or earned, not both.");
const facts = z.object({
  payoutDate: date, usualPayout: money, slowPayout: money, checkedThrough: date,
  usualTightest: dayCheck, slowTightest: dayCheck, slowFirstShort: dayCheck.nullable(),
  extraNeeded: money,
});

type Answer =
  | { status: "ok"; facts: z.input<typeof facts> }
  | { status: "not_found"; message: string };

function run(state: MoneyState, { drop, earned }: z.output<typeof input>): Answer {
  const week = slowWeekCheck(state, { drop, payout: earned });
  if (!week) return { status: "not_found", message: "The plan has no payout on a date, so there is no week to compare. Use what_if for a change in monthly income." };
  return { status: "ok", facts: week };
}

export const checkSlowWeek = {
  description: [
    "Compares a usual week with a slow one for someone paid by the week, by making their next payout smaller.",
    "Returns the usual and the slow payout, the tightest day of each (left is the money that day, short is how far below the minimum), the first day the slow week drops below the minimum, and extraNeeded: the money that would keep the minimum.",
    "Examples: \"What if this week is slow?\", \"What if I earn 1,000 less this week?\" (drop 1000), \"This week I only got 3,000\" (earned 3000).",
    "Not for months without any income, or for a change in a monthly salary: use what_if.",
  ].join(" "),
  effect: "preview" as const,
  input,
  facts,
  run,
};
