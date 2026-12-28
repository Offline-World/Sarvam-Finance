import { translate, type Language, type TextKey } from "@/i18n";
import { addMonths, type ISODate } from "@/lib/money/dates";
import { forecastSaving } from "@/lib/money/goals";
import { mostSaving } from "@/lib/money/most-saving";
import { DAYS_PER_MONTH } from "@/lib/money/savings";
import { readOwnNumbers } from "../app/own-numbers";
import { todayInIndia, type AppState } from "../app/store";

/** The questions, in order. */
export const STEPS = ["pay", "payday", "balance", "minimum", "rent", "power", "emi", "groceries", "transport", "eatingOut", "otherSpending", "goal"] as const;
export type Step = (typeof STEPS)[number];

export interface Answers {
  pay: number;
  payday: number;
  balance: number;
  /** The bank balance they never want to go below. */
  minimum: number;
  rent: number;
  /** Electricity and internet together. */
  power: number;
  emi: number;
  /** Everyday spending is asked for a month, which is how people know it. */
  groceries: number;
  transport: number;
  eatingOut: number;
  otherSpending: number;
  goal: { name: string; cost: number } | null;
  /** Saved each month. */
  saving: number;
}

/** The answers so far. A question that wasn't answered isn't here. */
export type Given = Partial<Answers>;

/** The form's own starting minimum, for someone who skips the question. */
export const MINIMUM = 5_000;

/** What a skipped question means. Pay and the bank balance can't be skipped. */
export const SKIPPED = { payday: 1, minimum: MINIMUM, rent: 0, power: 0, emi: 0, groceries: 0, transport: 0, eatingOut: 0, otherSpending: 0, goal: null } as const;

const ROUND = 100;
/** The plan keeps everyday spending as an amount a day. */
const aDay = (month: number) => (month / DAYS_PER_MONTH).toFixed(2);

/** She doesn't ask when, so it is a year from now, as in the form. */
export const goalDate = (): ISODate => addMonths(todayInIndia(), 12);

/** Through the form's own code, so a plan by voice and the same plan typed in are identical. */
export function planFrom(answers: Answers, language: Language): { error: TextKey } | { core: AppState["core"] } {
  const t = (key: TextKey) => translate(language, key);
  const { pay, payday, balance, minimum, rent, power, emi, goal, saving } = answers;
  const form = new FormData();
  const fields: Record<string, string | number> = {
    pay, payday, balance, saving, minimum,
    "bill-name-rent": t("billRent"), "bill-amount-rent": rent,
    "bill-name-power": t("billPower"), "bill-amount-power": power,
    "bill-name-emi": "EMI", "bill-amount-emi": emi,
    "daily-groceries": aDay(answers.groceries),
    "daily-transport": aDay(answers.transport),
    "daily-eating-out": aDay(answers.eatingOut),
    "daily-other": aDay(answers.otherSpending),
    ...(goal && { "goal-name-goal": goal.name || t("priyaGoal"), "goal-cost-goal": goal.cost, "goal-by-goal": goalDate() }),
  };
  for (const [name, value] of Object.entries(fields)) form.set(name, String(value));
  return readOwnNumbers(form, { bills: ["rent", "power", "emi"], goals: goal ? ["goal"] : [] }, { salary: t("ownSalary"), other: t("other") });
}

export interface Offer {
  /** What to save each month. 0 when nothing can be saved safely. */
  amount: number;
  /** The most that is safe. */
  most: number;
  /** Less than the goal needs to arrive within the year. */
  less: boolean;
}

/** What the goal needs over 12 months, but never more than is safe. */
export function offerFor(answers: Answers, language: Language): Offer | null {
  if (!answers.goal) return null;
  const plan = planFrom({ ...answers, saving: 0 }, language);
  if ("error" in plan) return null;
  const most = mostSaving(plan.core);
  const needed = Math.ceil(answers.goal.cost / 12 / ROUND) * ROUND;
  return { amount: Math.min(needed, most), most, less: needed > most };
}

/** When the goal would arrive, or null if it never does. */
export function arrival(answers: Answers, language: Language): ISODate | null {
  const plan = planFrom(answers, language);
  return "error" in plan ? null : (forecastSaving(plan.core).goals[0]?.reachedOn ?? null);
}
