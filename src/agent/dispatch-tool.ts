import "server-only";
import { z } from "zod";
import { dispatchCheck } from "../lib/money/dispatch-check";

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
  onlyIfReleased: z.array(z.string()),
  payInFull: z.array(z.string()),
  mostToPayIfOnlyOneIsLowered: z.array(z.object({
    id, name: z.string(), planned: money, amount: money,
    whilePayingInFull: z.array(z.object({ name: z.string(), amount: money })),
  })),
  mostToPayKeepsThrough: date,
});

export const checkDispatch = {
  description: [
    "Checks whether the dated payments due by a day, such as staff pay, can be made while keeping the minimum balance, also when a payment comes later, changes or stops being held.",
    "Returns before (the plan as it is) and after (with the changes, or null): left is the money after everything due that day and before anything that comes in, short is how far below the minimum that is.",
    "Also returns shortEarlier (an earlier day that already drops below), changedDays (the balance at the end of each changed payment's day), held money that isn't counted, onlyIfReleased (held payments the change counts as paid: when it isn't empty, always say the answer only holds once what is holding that payment up, such as a missing paper, is settled), payInFull (staff pay: never suggest paying staff less or later), and mostToPayIfOnlyOneIsLowered: for each other payment going out, the most it can be while the ones in whilePayingInFull are paid in full, so that every payment through mostToPayKeepsThrough can still be made. These are alternatives: join them with \"or\", never \"and\". Never say more than this can be paid, even if one day alone looks clear.",
    "short is what is missing if every payment goes out whole. Paying the smaller amount instead keeps the minimum, so never say they would still be short after it. When short is above 0, say staff should be paid in full, and suggest asking the supplier to take the smaller amount now and the rest later.",
    "Examples: \"Can I pay everyone Friday?\", \"What if the buyer pays Monday?\" (that payment's new date and released true), \"What can I pay the supplier now?\" (date is payday).",
    "Send days like \"Monday\" or \"Friday\" as YYYY-MM-DD. If you don't know the payday, call get_overview first.",
    "Not for buying something (check_purchase), for why a balance changes (explain_balance), or for monthly bills and income (what_if).",
  ].join(" "),
  effect: "preview" as const,
  input,
  facts,
  run: dispatchCheck,
};
