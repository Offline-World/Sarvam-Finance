import { z } from "zod";
import { amountsIn, daysIn, EVERY_DAY, EVERY_WEEK, parts, plain, saysMinus, saysNone } from "./heard";
import { correctedTo, saidOfAnother } from "./one-answer";
import type { Given } from "./plan";

/** One wrong field is only that question asked again, so it doesn't lose the others. */
const amount = z.number().int().nonnegative().max(1e9).nullable().catch(null);
/** Each amount of a kind that can have several. Our own code adds them up. */
const amounts = z.array(z.number().int().nonnegative().max(1e9)).catch([]);

/** What Dictate returns for `RULES`. */
export const picked = z.object({
  pay: amount, payday: z.number().int().min(1).max(31).nullable().catch(null), balance: amount, minimum: amount, rent: amount,
  power: amounts, emis: amounts, groceries: amount, transport: amount, eatingOut: amount, otherSpending: amounts,
  goal_name: z.string().nullable().catch(null), goal_cost: amount,
});
export type Picked = z.infer<typeof picked>;

/** Told to Dictate. Our own code adds up the lists and checks every figure afterwards. */
export const RULES =
  'Return JSON: {"pay": integer|null (rupees of salary each month), "payday": integer|null (day of the month, 1 to 31), ' +
  '"balance": integer|null (rupees in the bank now), "minimum": integer|null (rupees the speaker wants to always keep in the bank as a minimum balance), "rent": integer|null (rupees a month), ' +
  '"power": integer[] (each electricity or internet bill said, rupees a month; [0] if the speaker says there are none; [] if not said), ' +
  '"emis": integer[] (each EMI said, rupees a month; [0] if the speaker says there are none; [] if not said), ' +
  '"groceries": integer|null (rupees a month), "transport": integer|null (rupees a month), "eatingOut": integer|null (rupees a month), ' +
  '"otherSpending": integer[] (each other monthly expense said, such as recharges or shopping, rupees a month; [0] if the speaker says there are none; [] if not said), "goal_name": string|null (in the words of the speaker), "goal_cost": integer|null (rupees)}. ' +
  "Write null when it was not said, or when daily or weekly spending was said and not monthly. Write 0 only when the speaker says there is none. " +
  "Copy each figure as it was said: never add, convert or estimate. If the speaker corrects a figure, use the last one.";

const MOST_NAME = 40;

/**
 * The answers that can be trusted. A figure counts only if it is also in the words that were heard, because Dictate has
 * turned 45,000 into 45,00,000. Anything else is left out, and Priya asks that question.
 */
export function answersFrom(found: Picked, said: string): Given {
  const pieces = parts(said).map((part) => ({
    part,
    // An amount below zero is left out, so she asks that question on its own.
    amounts: saysMinus(part) ? [] : (amountsIn(part)?.amounts ?? []),
  }));
  const all = pieces.flatMap((one) => one.amounts);
  const monthly = pieces.filter(({ part }) => !EVERY_DAY.test(plain(part)) && !EVERY_WEEK.test(plain(part))).flatMap((one) => one.amounts);
  const none = saysNone(said) || all.includes(0);
  const heard = (value: number | null, from = all): value is number => value !== null && (value === 0 ? none : from.includes(value));

  // Dictate can put a figure under the wrong question. The words beside it decide.
  const wrong = (step: "pay" | "balance" | "minimum" | "rent" | "groceries" | "transport" | "eatingOut") => {
    const value = found[step];
    return value !== null && value > 0 && saidOfAnother(step, value, said);
  };

  const answers: Given = {};
  if (found.pay && heard(found.pay) && !wrong("pay")) answers.pay = found.pay;
  if (found.payday !== null && parts(said).flatMap(daysIn).includes(found.payday)) answers.payday = found.payday;
  if (heard(found.balance) && !wrong("balance")) answers.balance = found.balance;
  // One figure said once is the balance, not also the minimum to keep.
  if (heard(found.minimum) && !wrong("minimum") && (found.minimum !== found.balance || all.filter((one) => one === found.minimum).length > 1)) answers.minimum = found.minimum;
  if (heard(found.rent) && !wrong("rent")) answers.rent = found.rent;
  for (const key of ["groceries", "transport", "eatingOut"] as const) {
    const value = found[key];
    if (heard(value, monthly) && !wrong(key)) answers[key] = value;
  }

  // After a correction, a list can still hold the amount that was taken back.
  const corrected = correctedTo(said) !== undefined;
  const times = (list: number[], value: number) => list.filter((one) => one === value).length;
  const sum = (list: number[], from = all): number | undefined => {
    const total = list.reduce((so, one) => so + one, 0);
    // "5,500 in all, 3,000 and 2,500" must not be added up to 11,000.
    const holdsTotal = list.length > 2 && list.some((one) => one * 2 === total);
    const sure = list.length > 0 && !holdsTotal && !(corrected && list.length > 1) && list.every((one) => heard(one, from) && (one === 0 || times(list, one) <= times(from, one)));
    return sure ? total : undefined;
  };
  const sums = { power: sum(found.power), emi: sum(found.emis), otherSpending: sum(found.otherSpending, monthly) };
  for (const key of ["power", "emi", "otherSpending"] as const) if (sums[key] !== undefined) answers[key] = sums[key];

  if (heard(found.goal_cost)) {
    const name = found.goal_name?.trim() ?? "";
    const theirs = name.length <= MOST_NAME && plain(said).includes(plain(name));
    answers.goal = found.goal_cost === 0 ? null : { name: theirs ? name : "", cost: found.goal_cost };
  }
  return answers;
}
