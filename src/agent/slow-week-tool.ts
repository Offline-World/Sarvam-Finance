import "server-only";
import { z } from "zod";
import { compareSlowWeek } from "../lib/money/slow-week";
import type { MoneyState } from "../lib/money/types";

const date = z.iso.date();
const money = z.number();
const dayCheck = z.object({ date, left: money, short: money });

const input = z.strictObject({
  drop: money.positive().optional().describe("How much less they earn that week, only if they said an amount."),
});
const facts = z.object({
  payoutDate: date, usualPayout: money, slowPayout: money, checkedThrough: date,
  usualTightest: dayCheck, slowTightest: dayCheck, slowFirstShort: dayCheck.nullable(),
  extraNeeded: money,
});

type Answer =
  | { status: "ok"; facts: z.input<typeof facts> }
  | { status: "not_found"; message: string };

function run(state: MoneyState, { drop }: z.output<typeof input>): Answer {
  const week = compareSlowWeek(state, { drop });
  if (!week) return { status: "not_found", message: "The plan has no payout on a date, so there is no week to compare. Use what_if for a change in monthly income." };
  return {
    status: "ok",
    facts: {
      payoutDate: week.payoutDate,
      usualPayout: week.usual.payoutAmount,
      slowPayout: week.slow.payoutAmount,
      checkedThrough: week.through,
      usualTightest: week.usual.tightest,
      slowTightest: week.slow.tightest,
      slowFirstShort: week.slow.firstShort,
      extraNeeded: week.bufferNeeded,
    },
  };
}

export const checkSlowWeek = {
  description: [
    "Compares a usual week with a slow one for someone paid by the week, by making their next payout smaller.",
    "Returns the usual and the slow payout, the tightest day of each (left is the money that day, short is how far below the minimum), the first day the slow week drops below the minimum, and extraNeeded: the money that would keep the minimum.",
    "Examples: \"What if this week is slow?\", \"What if I earn 1,000 less this week?\".",
    "Not for months without any income, or for a change in a monthly salary: use what_if.",
  ].join(" "),
  effect: "preview" as const,
  input,
  facts,
  run,
};
