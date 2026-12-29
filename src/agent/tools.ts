import "server-only";
import { z } from "zod";
import { checkDispatch } from "./dispatch-tool";
import { documentFacts, documentInput, samplePayslips, searchPayslips } from "./payslip";
import { checkSlowWeek } from "./slow-week-tool";
import { planBreak } from "../lib/money/breaks";
import { addMonths } from "../lib/money/dates";
import { explainBalance, moneyOverview, tightestDayIn, unknownIds, whatIf } from "../lib/money/explain";
import { forecast, HORIZON_MONTHS, isSafe } from "../lib/money/forecast";
import { forecastSaving } from "../lib/money/goals";
import { mostSaving } from "../lib/money/most-saving";
import { comparePurchase, coversPrice, outlastsPay, PURPOSES } from "../lib/money/purchase";
import { cashFlowSafety, monthlyTakeHome } from "../lib/money/safety";
import { daysLater, monthlySurplus, savingIdeas } from "../lib/money/savings";
import type { ConfirmedPayslip } from "../documents/payslip-figures";
import type { MoneyState } from "../lib/money/types";

/** Furthest ahead a balance can be worked out. */
const MAX_MONTHS_AHEAD = 36;
const date = z.iso.date();
const id = z.string().min(1).max(100);
const money = z.number();
const amount = money.positive();
const point = z.object({ date, amount: money });
const summary = z.object({ firstBelow: point.nullable(), lowest: point });
const shortfall = z.object({
  cause: z.enum(["none", "already_there", "caused_by_this", "brought_forward"]),
  firstNew: point.nullable(), before: summary, after: summary,
});
const reached = z.enum(["no_monthly_saving", "no_share", "beyond_limit"]).nullable();
const goalForecast = z.object({ id, name: z.string(), reachedOn: date.nullable(), shortBy: money });
const emptyInput = z.strictObject({});

type ToolFailure = {
  status: "needs_input" | "not_found" | "unavailable";
  field?: string;
  message: string;
};
type Result<T> = { status: "ok"; facts: T } | ToolFailure;

function needs(field: string, message: string): ToolFailure {
  return { status: "needs_input", field, message };
}

function ok<T>(facts: T): Result<T> {
  return { status: "ok", facts };
}

function issueText(error: z.ZodError): string {
  const issue = error.issues[0];
  return `${issue.path.join(".") || "arguments"}: ${issue.message}`;
}

function defineTool<I extends z.ZodType, F extends z.ZodType>(definition: {
  description: string;
  effect: "preview" | "draft" | "read";
  input: I;
  facts: F;
  run: (state: MoneyState, input: z.output<I>, payslips: ConfirmedPayslip[]) => Result<z.input<F>> | Promise<Result<z.input<F>>>;
}) {
  const { input, facts, description, effect } = definition;
  return {
    description,
    effect,
    inputSchema: z.toJSONSchema(input, { target: "draft-07", io: "input" }),
    async run(state: MoneyState, args: unknown, payslips: ConfirmedPayslip[]): Promise<Result<z.output<F>>> {
      const parsed = input.safeParse(args);
      if (!parsed.success) return needs(parsed.error.issues[0].path.join(".") || "arguments", issueText(parsed.error));
      const result = await definition.run(state, parsed.data, payslips);
      return result.status === "ok" ? ok(facts.parse(result.facts)) : result;
    },
  };
}

const draft = z.strictObject({
  amount,
  date,
  category: z.string().trim().min(1).max(80),
  note: z.string().trim().max(280).optional(),
});
const purchase = z.strictObject({
  price: amount,
  purpose: z.enum(PURPOSES).optional().describe("What the screen should call it: go for a trip or an event they go to, give for a gift or money for someone, pay for a fee, a course or a service, buy for a thing. Always set it."),
  cheaperPrice: amount.optional(),
  emi: z.strictObject({
    months: z.number().int().min(1).max(120),
    perMonth: amount,
    payToday: money.nonnegative(),
  }).optional(),
  goalId: id.optional(),
  allowPause: z.boolean().optional(),
  allowCuts: z.boolean().optional(),
  maxTotalCost: amount.optional(),
  payOn: date.optional().describe("A future day they asked about paying on, YYYY-MM-DD. Use the 1st if they only name a month."),
});

const change = z.strictObject({
  balanceToday: money.optional().describe("Only when they ask about having another amount in the bank than their plan says, such as \"if I had 25,000\"."),
  amounts: z.array(z.strictObject({ id, perMonth: money.nonnegative() })).max(20).optional()
    .describe("New total per month for income, bills or daily spending already in the plan. When they say stop, give up or cancel, use 0, even for something find_savings only suggests reducing."),
  newBill: z.strictObject({ amount, dayOfMonth: z.number().int().min(1).max(31).optional() }).optional().describe("A monthly cost that isn't in the plan yet."),
  oneOff: z.strictObject({ direction: z.enum(["in", "out"]), amount, date: date.optional() }).optional()
    .describe("Money received or paid once, such as a bonus. Today if there is no date."),
  moveToGoal: z.strictObject({ goalId: id, amount }).optional().describe('Money moved from the balance into a goal: today, or on the oneOff date when oneOff is money coming in. Use "reserve" for the emergency reserve.'),
  monthlySaving: money.nonnegative().optional().describe("New total moved to savings each month."),
  monthsWithoutIncome: z.number().int().min(1).max(HORIZON_MONTHS).optional().describe("Months from now with no income at all."),
});

/** The rider sample has three years of weekly payouts, which the model would pay to read on every question. */
const MOST_DATED_PAYMENTS = 8;

/** A rider's or a shop's money comes on dates, not as a monthly amount. With no monthly amount, the whole year is checked. */
function hasIncome(state: MoneyState): boolean {
  return monthlyTakeHome(state) > 0 || (state.dated ?? []).some((item) => item.direction === "in" && item.date > state.today);
}

const tools = {
  plan_break: defineTool({
    description: [
      "Works out how to pay for something unplanned that can't wait, today, such as a hospital bill or a broken phone.",
      "Returns how much can be covered, whether it comes from spare money, the emergency reserve or goals, any part that can't be covered, and the new goal dates.",
      "Choose type emergency for health and family, urgent for something that must be fixed soon, and treat for something fun.",
      "Examples: \"My father is in hospital, I need 20,000\", \"My bike broke down, 8,000 to repair\".",
      "Not for anything they are choosing to pay for, such as something to buy, a trip, a gift or a wedding: use check_purchase.",
    ].join(" "),
    effect: "preview",
    input: z.strictObject({ type: z.enum(["emergency", "urgent", "treat"]), amount, date }),
    facts: z.object({
      requested: money, funded: money, uncovered: money, date, balanceFloorSafe: z.boolean(),
      sources: z.array(z.object({ from: z.enum(["spare", "reserve", "goal"]), goalId: id.optional(), name: z.string(), amount: money })),
      sourceRequiringPermission: z.enum(["reserve", "goals"]).nullable(),
      affordableCatchUp: money.nullable(), reserveFullOn: date.nullable(), goals: z.array(goalForecast),
      goalDelays: z.array(z.object({ id, name: z.string(), days: z.number().int().nullable() })),
      catchUpReserveFullOn: date.nullable(), catchUpGoals: z.array(goalForecast),
      safeThrough: date, warningThrough: date, laterWarning: point.nullable(),
      existingShortfall: summary, shortfall,
    }),
    run(state, request) {
      if (request.date !== state.today) return needs("date", `The demo previews breaks paid today (${state.today}).`);
      if (request.type !== "emergency" && !hasIncome(state)) {
        return needs("takeHome", "Add a monthly take-home amount or dated income to choose a safety window.");
      }
      const result = planBreak(state, request);
      const planned = forecastSaving(state).goals;
      return ok({
        requested: request.amount,
        funded: request.amount - result.uncovered,
        uncovered: result.uncovered,
        date: request.date,
        balanceFloorSafe: result.after.safe,
        sources: result.taken,
        sourceRequiringPermission: result.canAlsoUse,
        affordableCatchUp: result.extraPerMonth,
        reserveFullOn: result.after.saving.reserveFullOn,
        goals: result.after.saving.goals,
        goalDelays: result.after.saving.goals.map(({ id, name, reachedOn }, i) => ({ id, name, days: daysLater(planned[i].reachedOn, reachedOn) })),
        catchUpReserveFullOn: result.catchUpSaving.reserveFullOn,
        catchUpGoals: result.catchUpSaving.goals,
        safeThrough: result.safeThrough,
        warningThrough: result.warningThrough,
        laterWarning: result.laterWarning,
        existingShortfall: result.existingShortfall,
        shortfall: result.shortfall,
      });
    },
  }),
  get_cash_flow: defineTool({
    description: [
      "Returns how much is safe to spend today without going below the minimum balance, and the first and lowest dips in the next 12 months.",
      "Examples: \"How much can I spend today?\", \"Will I be okay next month?\".",
      "For why the balance changes, or the balance on a date, use explain_balance. For bills, income or totals use get_overview.",
    ].join(" "),
    effect: "preview",
    input: emptyInput,
    facts: z.object({
      date, openingCash: money, minimumBalance: money, safeSpendingToday: money,
      safeThrough: date, warningThrough: date, laterWarning: point.nullable(), lowest: point,
      existingShortfall: summary, shortfall,
      modelledObligations: z.string(),
    }),
    run(state) {
      if (!hasIncome(state)) return needs("takeHome", "Add a monthly take-home amount or dated income to calculate safe spending.");
      return ok({
        ...cashFlowSafety(state), date: state.today, openingCash: state.balance,
        minimumBalance: state.minimumBalance,
        modelledObligations: "Recurring bills, dated one-off payments, usual daily spending and savings.",
      });
    },
  }),
  get_goals: defineTool({
    description: [
      "Returns progress on the emergency reserve and on one goal or all goals: saved, target, the date it will be reached, the date it was wanted by, and how much would be missing then.",
      "Examples: \"When will I have my laptop?\", \"Are my goals on track?\".",
      "Pass goalId only for one goal. To see how to reach a goal sooner, also call find_savings, or test an idea with what_if.",
    ].join(" "),
    effect: "preview",
    input: z.strictObject({ goalId: id.optional() }),
    facts: z.object({
      reserve: z.object({ saved: money, target: money, fullOn: date.nullable(), reason: reached }),
      goals: z.array(goalForecast.extend({ target: money, saved: money, wantedBy: date, reason: reached })),
      savingPlanAffordable: z.boolean(),
    }),
    run(state, { goalId }) {
      const goals = state.goals.filter((goal) => goalId === undefined || goal.id === goalId);
      if (goalId !== undefined && goals.length === 0) return { status: "not_found", field: "goalId", message: "No matching savings goal was found." };
      const projected = forecastSaving(state);
      const goalRows = goals.map((goal) => {
        const result = projected.goals.find((item) => item.id === goal.id);
        if (!result) throw new Error("Goal forecast is missing a selected goal.");
        const reason: z.infer<typeof reached> = result.reachedOn ? null : state.monthlySaving === 0 ? "no_monthly_saving"
          : goal.share === 0 ? "no_share" : "beyond_limit";
        return { ...result, saved: goal.saved, target: goal.target, wantedBy: goal.wantedBy, reason };
      });
      const reserveReason: z.infer<typeof reached> = projected.reserveFullOn ? null
        : state.monthlySaving === 0 ? "no_monthly_saving" : "beyond_limit";
      return ok({
        reserve: { ...state.reserve, fullOn: projected.reserveFullOn, reason: reserveReason },
        goals: goalRows,
        savingPlanAffordable: isSafe(state, forecast(state)),
      });
    },
  }),
  find_savings: defineTool({
    description: [
      "Returns each bill or habit the person said they could cut, largest first, with the money saved per month and how many days sooner each goal would arrive if that money is saved.",
      "Also returns what is left each month, how much of it isn't going to savings yet, and mostPerMonth: the most that can be saved every month without going below the minimum.",
      "Examples: \"Where can I save?\", \"How much can I safely save each month?\", \"How can I reach my goal faster?\".",
      "To combine several cuts, or to test an amount the person chose, use what_if.",
    ].join(" "),
    effect: "preview",
    input: emptyInput,
    facts: z.object({
      monthlySurplus: money, monthlySaving: money, unassigned: money, mostPerMonth: money,
      ideas: z.array(z.object({
        cut: z.object({ id, name: z.string(), kind: z.enum(["stop", "reduce"]), savedPerMonth: money }),
        goals: z.array(z.object({ id, name: z.string(), daysSooner: z.number().int().nullable() })),
      })),
    }),
    run(state) {
      const surplus = monthlySurplus(state);
      return ok({ monthlySurplus: surplus, monthlySaving: state.monthlySaving,
        unassigned: surplus - state.monthlySaving, mostPerMonth: mostSaving(state), ideas: savingIdeas(state) });
    },
  }),
  check_purchase: defineTool({
    description: [
      "Compares every way to pay for one thing they are choosing: something to buy, a trip, a gift, a wedding or a course. Pay today, wait, EMI, a cheaper version, or paying with spending cuts.",
      "Returns options with the best one marked recommended. Each has whether it is safe, the total cost, the payment date, the lowest balance and how many days it delays each goal.",
      "Only the price is needed, because paying today and waiting are always compared. Add emi only when the person mentions one. If they mention no upfront amount, payToday is 0.",
      "Pass goalId only when that goal is for this same thing, because its money is then used. Pass payOn when they name a day or month.",
      "Examples: \"Can I buy a 40,000 phone?\", \"Can I go on a 20,000 trip in February?\", \"60,000 laptop on a 12 month EMI of 5,500?\". To compare two things, call it once for each.",
      "Not for an emergency or repair: use plan_break.",
    ].join(" "),
    effect: "preview",
    input: purchase,
    facts: z.object({
      price: money,
      options: z.array(z.object({
        kind: z.enum(["payNow", "wait", "saveUp", "emi", "cheaper", "withCuts", "onDate"]),
        recommended: z.boolean(),
        safe: z.boolean(), totalCost: money, firstPaymentDate: date,
        lowest: point, safeThrough: date, warningThrough: date,
        laterWarning: point.nullable(), existingShortfall: summary, shortfall, pausedMonths: z.number().int(),
        goalMoneyUsed: money,
        cuts: z.array(z.object({ id, name: z.string(), kind: z.enum(["stop", "reduce"]), savedPerMonth: money })),
        goalDelays: z.array(z.object({ id, name: z.string(), days: z.number().int().nullable() })),
      })),
    }),
    run(state, request) {
      if (request.cheaperPrice !== undefined && request.cheaperPrice >= request.price) {
        return needs("cheaperPrice", "The cheaper price must be below the full price.");
      }
      if (request.emi && !coversPrice(request.emi, request.price)) {
        return needs("emi", "The quoted payments add up to less than the price. Check the upfront payment, number of instalments, and amount per instalment.");
      }
      if (!hasIncome(state)) return needs("takeHome", "Add a monthly take-home amount or dated income to choose a safety window.");
      if (request.goalId && !state.goals.some((goal) => goal.id === request.goalId)) {
        return { status: "not_found", field: "goalId", message: "No matching savings goal was found." };
      }
      if (request.payOn && (request.payOn <= state.today || request.payOn > addMonths(state.today, HORIZON_MONTHS))) {
        return needs("payOn", `Today is ${state.today}. Use a later day, at most ${HORIZON_MONTHS} months ahead, or leave it out for today.`);
      }
      if (request.emi && outlastsPay(state, request.emi)) {
        return needs("emi.months", "Their plan doesn't show pay for that long, so this EMI can't be checked. Say so, and offer to check one with fewer months.");
      }
      // They come best first, so the model and the card on the screen recommend the same one.
      const options = comparePurchase(state, request).map((option, i) => {
        return { ...option, recommended: i === 0 && option.safe, firstPaymentDate: option.payments[0].date };
      });
      return ok({ price: request.price, options });
    },
  }),
  draft_expense: defineTool({
    description: [
      "Prepares an entry for money the person has already spent, for them to check and confirm.",
      "Examples: \"I spent 320 on dinner yesterday\", \"Paid 500 for petrol\".",
      "Work out the date from words like yesterday, and use today if they don't say. Choose the category from what it was spent on, such as Groceries, Eating out, Transport or Shopping.",
      "Not for something they are thinking of buying.",
    ].join(" "),
    effect: "draft",
    input: draft,
    facts: draft,
    run(state, input) {
      if (input.date > state.today) return needs("date", "Use a date on or before today for an expense already paid.");
      return ok(input);
    },
  }),
  search_documents: defineTool({
    description: [
      "Reads one figure from the payslips and tax returns the person has uploaded and confirmed, such as basic pay, HRA, EPF, TDS, net pay, taxable income or tax refund.",
      "Pass their question as query, the figure as field and, for a payslip, the pay month as period (YYYY-MM) only if they named one.",
      "Examples: \"How much TDS was cut?\", \"What is my basic pay?\", \"What refund am I getting?\".",
      "For the salary amount or payday in their plan use get_overview. If the status is not_found, no confirmed paper has it, so suggest adding it in Papers.",
    ].join(" "),
    effect: "read",
    input: documentInput,
    facts: documentFacts,
    run(_state, input, payslips) {
      const facts = searchPayslips(payslips, input);
      if (!facts) return { status: "not_found", message: "No confirmed paper has that figure." };
      return ok(facts);
    },
  }),
  get_overview: defineTool({
    description: [
      "Returns everything in the person's plan: balance, minimum balance, income and payday, every bill with its amount and day (largest first), dated one-off payments (including any held income), daily spending by category, monthly totals, what is left each month, the emergency reserve and goals.",
      "Examples: \"How much is my rent?\", \"When is my salary paid?\", \"Which bill is biggest?\", \"Give me a summary of my finances\", \"What should I fix first?\".",
      "monthlyTotals is an average month. For \"next month\", or what will be left in it, use nextMonth, which counts that month's own days and is what the Today page shows.",
      "Start here for any question about what they earn, pay, spend or have left. For advice on what to fix, also call find_savings.",
      `Lists only the next ${MOST_DATED_PAYMENTS} dated payments: laterDatedPaymentsNotListed counts the rest.`,
    ].join(" "),
    effect: "read",
    input: emptyInput,
    facts: z.custom<ReturnType<typeof moneyOverview> & { laterDatedPaymentsNotListed: number }>(),
    run(state) {
      const { datedPayments, ...overview } = moneyOverview(state);
      return ok({ ...overview, datedPayments: datedPayments.slice(0, MOST_DATED_PAYMENTS), laterDatedPaymentsNotListed: Math.max(0, datedPayments.length - MOST_DATED_PAYMENTS) });
    },
  }),
  explain_balance: defineTool({
    description: [
      "Returns the balance on a future date and everything that moves it between today and then: recurring income, each bill, dated one-off payments (datedIn, datedOut, and heldIncome which is not counted), daily spending and money moved to savings.",
      "Lists only what happens up to that day, so a bill that isn't listed comes later and didn't cause the balance.",
      "Give a date, or a month to explain its tightest day. With neither, it explains the tightest day of the next 12 months.",
      "Examples: \"Why does my balance drop in January?\" (month), \"How much will I have on 15 March?\" (date), \"When will money be tightest?\" (neither).",
    ].join(" "),
    effect: "read",
    input: z.strictObject({
      date: date.optional().describe("One day, YYYY-MM-DD."),
      month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional().describe("A month, YYYY-MM, to explain its tightest day."),
    }),
    facts: z.custom<ReturnType<typeof explainBalance>>(),
    run(state, { date, month }) {
      const last = addMonths(state.today, MAX_MONTHS_AHEAD);
      if ((date && (date <= state.today || date > last)) || (month && (month < state.today.slice(0, 7) || month >= last.slice(0, 7)))) {
        return needs(date ? "date" : "month", `Today is ${state.today}. Use a later time, less than ${MAX_MONTHS_AHEAD} months ahead. If they didn't name a year, they mean the next one.`);
      }
      return ok(explainBalance(state, date ?? (month && tightestDayIn(state, month))));
    },
  }),
  what_if: defineTool({
    description: [
      "Tests a change to the plan and returns the next 12 months before and after it: money left each month, the tightest day, the first day below the minimum, and new goal dates.",
      "ifTheExtraMoneyIsAlsoSaved shows the goal dates when money freed by the change goes into savings.",
      "Examples: rent goes up by 3,000 (amounts: rent with its new total, from get_overview), stop the gym (amounts: gym with 0), a 30,000 bonus put into a goal (oneOff in 30,000 and moveToGoal 30,000), three months without a salary (monthsWithoutIncome 3), save 5,000 more (monthlySaving with the new total).",
      "\"If I had 25,000 in the bank, could I pay 20,000 for a trip?\" is balanceToday 25,000 with oneOff out 20,000.",
      "Combine several changes in one call. To compare ideas, call it once for each.",
    ].join(" "),
    effect: "preview",
    input: change,
    facts: z.custom<ReturnType<typeof whatIf>>(),
    run(state, { oneOff, newBill, ...rest }) {
      const unknown = unknownIds(state, rest);
      if (unknown.length) return needs("id", `These IDs aren't in the plan: ${unknown.join(", ")}. Use the IDs from the list you were given.`);
      if (oneOff?.date && (oneOff.date < state.today || oneOff.date > addMonths(state.today, HORIZON_MONTHS))) {
        return needs("oneOff.date", "Use a date from today to 12 months ahead.");
      }
      if (!oneOff && !newBill && Object.values(rest).every((value) => value === undefined)) return needs("arguments", "Give at least one change to test.");
      return ok(whatIf(state, {
        ...rest,
        oneOff: oneOff && { ...oneOff, date: oneOff.date ?? state.today },
        newBill: newBill && { ...newBill, dayOfMonth: newBill.dayOfMonth ?? 1 },
      }));
    },
  }),
  check_dispatch: defineTool(checkDispatch),
  check_slow_week: defineTool(checkSlowWeek),
};

export type ToolName = keyof typeof tools;
export type FinanceFacts<K extends ToolName> = Extract<Awaited<ReturnType<(typeof tools)[K]["run"]>>, { status: "ok" }>["facts"];

export function isToolName(name: string): name is ToolName {
  return Object.hasOwn(tools, name);
}

/** Drop what zod adds that tells the model nothing, because every question pays for it again. */
function withoutNoise(schema: object): Record<string, unknown> {
  return JSON.parse(JSON.stringify(schema, (key, value) => (key === "$schema" || Math.abs(value) === Number.MAX_SAFE_INTEGER ? undefined : value)));
}

export const toolCatalog = (Object.keys(tools) as ToolName[]).map((name) => {
  const { description, inputSchema, effect } = tools[name];
  return { name, description, inputSchema: withoutNoise(inputSchema), effect };
});

/** Payslips default to the made-up one, for the demo tool page. */
export async function runTool(state: MoneyState, name: string, args: unknown, payslips = samplePayslips()) {
  if (!isToolName(name)) return { status: "unavailable", message: "This tool is unavailable in the demo." } as const;
  return tools[name].run(state, args, payslips);
}
