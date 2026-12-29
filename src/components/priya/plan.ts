import { translate, type Language, type TextKey } from "@/i18n";
import { addDays, addMonths, dayInMonth, type ISODate } from "@/lib/money/dates";
import { forecastSaving } from "@/lib/money/goals";
import { mostSaving } from "@/lib/money/most-saving";
import type { ShownRole } from "@/lib/money/roles";
import { DAYS_PER_MONTH } from "@/lib/money/savings";
import { weekdayOf } from "@/lib/money/weekdays";
import { readOwnNumbers } from "../app/own-numbers";
import { todayInIndia, type AppState } from "../app/store";
import { MEANS } from "./more-words";

/** The questions about a salary, in order. */
export const STEPS = ["pay", "payday", "balance", "minimum", "rent", "power", "emi", "groceries", "transport", "eatingOut", "otherSpending", "goal"] as const;
/** A rider is paid by the week, so there is no payday to ask for. */
const RIDER_STEPS = ["week", "balance", "minimum", "rent", "emi", "transport", "eatingOut", "groceries", "otherSpending"] as const;
/** What a shop has to pay and will be paid, each with its date. */
const SHOP_STEPS = ["balance", "minimum", "staff", "staffDay", "supplier", "supplierDay", "customer", "customerDay"] as const;
export type Step = (typeof STEPS)[number] | (typeof RIDER_STEPS)[number] | (typeof SHOP_STEPS)[number];
const STEPS_FOR: Record<ShownRole, readonly Step[]> = { me: STEPS, delivery: RIDER_STEPS, business: SHOP_STEPS };

/** The date that goes with an amount. Without an amount, it isn't asked. */
export const DAY_OF = { staff: "staffDay", supplier: "supplierDay", customer: "customerDay" } as const;
export type Dated = keyof typeof DAY_OF;
export const isDated = (step: Step): step is Dated => step in DAY_OF;
/** Which amount a date belongs to. */
export const amountOf = (step: Step): Dated | undefined => (Object.keys(DAY_OF) as Dated[]).find((one) => DAY_OF[one] === step);

/** What is still asked of this person, given what they have said. */
export const stepsFor = (role: ShownRole, given: Given): Step[] =>
  STEPS_FOR[role].filter((step) => {
    const amount = amountOf(step);
    return !amount || given[amount] !== 0;
  });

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

/** Only a rider or a shop is asked these. */
interface RoleAnswers {
  /** Earned in a usual week. */
  week: number;
  staff: number;
  /** Days of the month. */
  staffDay: number;
  supplier: number;
  supplierDay: number;
  customer: number;
  customerDay: number;
}

/** The answers so far. A question that wasn't answered isn't here. */
export type Given = Partial<Answers & RoleAnswers>;

/** The form's own starting minimum, for someone who skips the question. A rider keeps less, as in the sample. */
export const MINIMUM = 5_000;
export const minimumFor = (role: ShownRole) => (role === "delivery" ? 1_000 : MINIMUM);

/** What a skipped question means. Pay, the bank balance and the date of a payment can't be skipped. */
export const skipped = (role: ShownRole): Given => ({ payday: 1, minimum: minimumFor(role), staff: 0, supplier: 0, customer: 0, rent: 0, power: 0, emi: 0, groceries: 0, transport: 0, eatingOut: 0, otherSpending: 0, goal: null });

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

/** The next time a day of the month comes. A payment dated today would already be in the balance. */
export function nextOn(day: number, today = todayInIndia()): ISODate {
  const thisMonth = dayInMonth(today, 0, day);
  return thisMonth > today ? thisMonth : dayInMonth(today, 1, day);
}

/** As many weeks as the rider in the sample has. */
const WEEKS = 160;
const MONDAY = 1;

/** A rider's plan: the same bills and spending, with money every Monday in place of a salary. */
function riderPlan(given: Given, language: Language): ReturnType<typeof planFrom> {
  const { week = 0 } = given;
  const nothing: Answers = {
    pay: week, payday: 1, balance: 0, minimum: 0, rent: 0, power: 0, emi: 0, groceries: 0, transport: 0, eatingOut: 0, otherSpending: 0, goal: null, saving: 0,
  };
  const plan = planFrom({ ...nothing, ...given, pay: week }, language);
  if ("error" in plan) return plan;
  const { core } = plan;
  const first = addDays(core.today, (MONDAY - weekdayOf(core.today) + 7) % 7 || 7);
  return {
    core: {
      ...core,
      recurring: core.recurring.filter(({ direction }) => direction === "out"),
      dated: Array.from({ length: WEEKS }, (_, i) => ({
        id: `week-${i + 1}`, name: translate(language, "filePayout"), direction: "in" as const, amount: week, date: addDays(first, i * 7),
      })),
    },
  };
}

/** A shop's plan: what it has, and the next payments to staff, to a supplier and from a customer. */
function shopPlan(given: Given, language: Language): { core: AppState["core"] } {
  const t = (key: TextKey) => translate(language, key);
  const { balance = 0, minimum = 0 } = given;
  const payment = (id: string, step: Dated, name: TextKey, direction: "in" | "out") => {
    const [amount, day] = [given[step], given[DAY_OF[step]]];
    return amount && day ? [{ id, name: t(name), direction, amount, date: nextOn(day) }] : [];
  };
  return {
    core: {
      today: todayInIndia(),
      balance,
      minimumBalance: minimum,
      recurring: [],
      // The same ids as in the sample, so Priya knows which is which when one changes.
      dated: [
        ...payment("advance", "supplier", "nameSupplier", "out"),
        ...payment("payroll", "staff", "namePayroll", "out"),
        ...payment("customer", "customer", "priyaCustomer", "in"),
      ],
      habits: [],
      reserve: { target: 0, saved: 0 },
      goals: [],
      monthlySaving: 0,
      savingDay: 1,
    },
  };
}

/** The plan for whoever answered. */
export function planOf(role: ShownRole, given: Given, language: Language): ReturnType<typeof planFrom> {
  if (role === "delivery") return riderPlan(given, language);
  if (role === "business") return shopPlan(given, language);
  return planFrom(given as Answers, language);
}

/** Where someone's own numbers open, as on the doors of the home page. */
export const PAGE_FOR: Record<ShownRole, string> = { me: "/today", delivery: "/today", business: "/dispatch" };

const ROLE_WORDS: [ShownRole, RegExp][] = [
  ["delivery", /deliver|rider|swiggy|zomato|డెలివరీ|రైడర్|डिली?वरी|राइडर/i],
  ["business", /\bshop|business|store|owner|షాపు|షాప్|దుకాణ|వ్యాపార|दुकान|व्यापार|बिज़?नेस/i],
  ["me", /salar|\bjob\b|employee|office|జీతం|శాలరీ|ఉద్యోగ|सैलरी|वेतन|तनख|नौकरी/i],
];
/** Who someone says they are. `names` are the names on the buttons, in their language. Null when it isn't one of the three. */
export function readRole(text: string, names: Record<ShownRole, string>): ShownRole | null {
  const said = text.toLowerCase();
  const found = ROLE_WORDS.filter(([role, words]) =>
    words.test(said) || (role === "me" && MEANS.salary.test(said)) || names[role].toLowerCase().split(/\s+/).some((word) => word.length > 3 && said.includes(word)),
  );
  return found.length === 1 ? found[0][0] : null;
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
