import "server-only";
import { z } from "zod";
import { documentFacts, documentInput, searchSample } from "./payslip";
import { planBreak } from "../lib/money/breaks";
import { forecast, isSafe } from "../lib/money/forecast";
import { forecastSaving } from "../lib/money/goals";
import { comparePurchase } from "../lib/money/purchase";
import { cashFlowSafety, monthlyTakeHome } from "../lib/money/safety";
import { monthlySurplus, savingIdeas } from "../lib/money/savings";
import type { MoneyState } from "../lib/money/types";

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
  run: (state: MoneyState, input: z.output<I>) => Result<z.input<F>> | Promise<Result<z.input<F>>>;
}) {
  const { input, facts, description, effect } = definition;
  return {
    description,
    effect,
    inputSchema: z.toJSONSchema(input, { target: "draft-07", io: "input" }),
    validate(args: unknown) {
      const parsed = input.safeParse(args);
      return parsed.success ? undefined : issueText(parsed.error);
    },
    async run(state: MoneyState, args: unknown): Promise<Result<z.output<F>>> {
      const parsed = input.safeParse(args);
      if (!parsed.success) return needs(parsed.error.issues[0].path.join(".") || "arguments", issueText(parsed.error));
      const result = await definition.run(state, parsed.data);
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
});

const tools = {
  plan_break: defineTool({
    description: "Preview funding an unplanned expense, such as a hospital bill or a broken phone. Use for payments today. Ask for the amount, date or expense type when unclear. This tool does not spend money.",
    effect: "preview",
    input: z.strictObject({ type: z.enum(["emergency", "urgent", "treat"]), amount, date }),
    facts: z.object({
      requested: money, funded: money, uncovered: money, date, balanceFloorSafe: z.boolean(),
      sources: z.array(z.object({ from: z.enum(["spare", "reserve", "goal"]), goalId: id.optional(), name: z.string(), amount: money })),
      sourceRequiringPermission: z.enum(["reserve", "goals"]).nullable(),
      affordableCatchUp: money.nullable(), reserveFullOn: date.nullable(), goals: z.array(goalForecast),
      catchUpReserveFullOn: date.nullable(), catchUpGoals: z.array(goalForecast),
      safeThrough: date, warningThrough: date, laterWarning: point.nullable(),
      existingShortfall: summary, shortfall,
    }),
    run(state, request) {
      if (request.date !== state.today) return needs("date", `The demo previews breaks paid today (${state.today}).`);
      if (request.type !== "emergency" && monthlyTakeHome(state) === 0) {
        return needs("takeHome", "Add a monthly take-home amount to choose a safety window.");
      }
      const result = planBreak(state, request);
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
    description: "Show how much cash is safe to spend today and when the balance is projected to be tight. For monthly spending cuts use find_savings.",
    effect: "preview",
    input: emptyInput,
    facts: z.object({
      date, openingCash: money, minimumBalance: money, safeSpendingToday: money,
      safeThrough: date, warningThrough: date, laterWarning: point.nullable(), lowest: point,
      existingShortfall: summary, shortfall,
      modelledObligations: z.string(),
    }),
    run(state) {
      if (monthlyTakeHome(state) === 0) return needs("takeHome", "Add a monthly take-home amount to calculate safe spending.");
      return ok({
        ...cashFlowSafety(state), date: state.today, openingCash: state.balance,
        minimumBalance: state.minimumBalance,
        modelledObligations: "Recurring bills, usual daily spending and savings. One-off bills are outside this demo forecast.",
      });
    },
  }),
  get_goals: defineTool({
    description: "Show progress, projected completion date, and shortfall for a named savings goal or all goals. Use the known goal ID if there is one clear match; ask if ambiguous.",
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
    description: "Suggest spending cuts and show their monthly value and estimated effect on savings goals. Use when the user wants to save more each month.",
    effect: "preview",
    input: emptyInput,
    facts: z.object({
      monthlySurplus: money, monthlySaving: money, unassigned: money,
      ideas: z.array(z.object({
        cut: z.object({ id, name: z.string(), kind: z.enum(["stop", "reduce"]), savedPerMonth: money }),
        goals: z.array(z.object({ id, name: z.string(), daysSooner: z.number().int().nullable() })),
      })),
    }),
    run(state) {
      const surplus = monthlySurplus(state);
      return ok({ monthlySurplus: surplus, monthlySaving: state.monthlySaving,
        unassigned: surplus - state.monthlySaving, ideas: savingIdeas(state) });
    },
  }),
  check_purchase: defineTool({
    description: "Compare payment options for a planned purchase. Use for buying now, waiting, a cheaper option or EMI. For EMI ask for instalment count, amount per instalment and upfront amount. Use plan_break for an unexpected bill.",
    effect: "preview",
    input: purchase,
    facts: z.object({
      price: money,
      options: z.array(z.object({
        kind: z.enum(["payNow", "wait", "saveUp", "emi", "cheaper", "withCuts"]),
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
      if (request.emi && request.emi.payToday + request.emi.months * request.emi.perMonth < request.price - 0.01) {
        return needs("emi", "The quoted payments add up to less than the price. Check the upfront payment, number of instalments, and amount per instalment.");
      }
      if (monthlyTakeHome(state) === 0) return needs("takeHome", "Add a monthly take-home amount to choose a safety window.");
      if (request.goalId && !state.goals.some((goal) => goal.id === request.goalId)) {
        return { status: "not_found", field: "goalId", message: "No matching savings goal was found." };
      }
      const options = comparePurchase(state, request).map((option) => {
        return { ...option, firstPaymentDate: option.payments[0].date };
      });
      return ok({ price: request.price, options });
    },
  }),
  draft_expense: defineTool({
    description: "Prepare an expense entry when the user asks to log a payment they already made. Ask for amount, category and date when unclear. The result is a draft for review.",
    effect: "draft",
    input: draft,
    facts: draft,
    run(state, input) {
      if (input.date > state.today) return needs("date", "Use a date on or before today for an expense already paid.");
      return ok(input);
    },
  }),
  search_documents: defineTool({
    description: "Look up a figure on a confirmed payslip, including net salary, gross salary, EPF or TDS. Supply the original question, the requested field and any explicit pay month (YYYY-MM). For everyday spending use get_cash_flow.",
    effect: "read",
    input: documentInput,
    facts: documentFacts,
    async run(_state, input) {
      const facts = await searchSample(input);
      if (!facts) return { status: "not_found", message: "No matching confirmed sample document was found." };
      return ok(facts);
    },
  }),
};

export type ToolName = keyof typeof tools;
export type FinanceFacts<K extends ToolName> = Extract<Awaited<ReturnType<(typeof tools)[K]["run"]>>, { status: "ok" }>["facts"];

export function isToolName(name: string): name is ToolName {
  return Object.hasOwn(tools, name);
}

export const toolCatalog = (Object.keys(tools) as ToolName[]).map((name) => {
  const { description, inputSchema, effect } = tools[name];
  return { name, description, inputSchema, effect };
});

export function validateToolArguments(name: string, args: unknown): string | undefined {
  return isToolName(name) ? tools[name].validate(args) : "Choose an enabled tool.";
}

export async function runTool(state: MoneyState, name: string, args: unknown) {
  if (!isToolName(name)) return { status: "unavailable", message: "This tool is unavailable in the demo." } as const;
  return tools[name].run(state, args);
}
