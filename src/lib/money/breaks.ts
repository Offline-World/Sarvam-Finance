import type { ISODate } from "./dates";
import { earliestSafeDate, forecast, isSafe, spareMoney, type Day } from "./forecast";
import { forecastSaving, type SavingForecast } from "./goals";
import type { MoneyState } from "./types";

export type BreakType = "emergency" | "urgent" | "treat";

export interface BreakRequest {
  type: BreakType;
  amount: number;
  date: ISODate;
  /** Urgent only: the user agrees to use the reserve after goals. */
  allowReserve?: boolean;
  /** Treat only: the user has seen the delay and agrees to use goal money. */
  allowGoals?: boolean;
}

export interface Taken {
  from: "spare" | "reserve" | "goal";
  goalId?: string;
  name: string;
  amount: number;
}

export interface BreakPlan {
  taken: Taken[];
  /** Part of the payment no allowed source can cover. */
  uncovered: number;
  /** Agreeing to this source would cover more. */
  canAlsoUse: "reserve" | "goals" | null;
  before: { days: Day[]; saving: SavingForecast };
  after: { days: Day[]; saving: SavingForecast; state: MoneyState; safe: boolean };
  /** Extra monthly saving that restores every original date. Null if nothing can. */
  extraPerMonth: number | null;
  /** Treat only: ways to do it without touching goals. */
  gentler: { amountToday: number; fullAmountOn: ISODate | null } | null;
}

/**
 * Decide where an unplanned payment comes from.
 *   emergency: spare money, reserve, goals
 *   urgent:    spare money, goals, and the reserve only if agreed
 *   treat:     spare money, and goals only if agreed; never the reserve
 * Goals wanted latest are used first. Only money already set aside today counts.
 */
export function planBreak(state: MoneyState, request: BreakRequest): BreakPlan {
  if (!(request.amount > 0)) throw new Error("The amount must be more than zero");
  const { type, amount, date } = request;
  const spare = spareMoney(state, date);

  const fromSpare: Taken = { from: "spare", name: "Spare money", amount: spare };
  const fromReserve: Taken = { from: "reserve", name: "Emergency reserve", amount: state.reserve.saved };
  const fromGoals: Taken[] = [...state.goals]
    .sort((a, b) => b.wantedBy.localeCompare(a.wantedBy))
    .map((goal) => ({ from: "goal", goalId: goal.id, name: goal.name, amount: goal.saved }));
  const sources: Record<BreakType, Taken[]> = {
    emergency: [fromSpare, fromReserve, ...fromGoals],
    urgent: [fromSpare, ...fromGoals, ...(request.allowReserve ? [fromReserve] : [])],
    treat: [fromSpare, ...(request.allowGoals ? fromGoals : [])],
  };

  let uncovered = amount;
  const taken: Taken[] = [];
  for (const source of sources[type]) {
    const used = Math.min(source.amount, uncovered);
    if (used > 0) taken.push({ ...source, amount: used });
    uncovered -= used;
  }

  const usedFrom = (match: (item: Taken) => boolean) =>
    taken.filter(match).reduce((sum, item) => sum + item.amount, 0);
  const afterState: MoneyState = {
    ...state,
    reserve: { ...state.reserve, saved: state.reserve.saved - usedFrom((t) => t.from === "reserve") },
    goals: state.goals.map((goal) => ({ ...goal, saved: goal.saved - usedFrom((t) => t.goalId === goal.id) })),
  };
  const spareUsed = usedFrom((t) => t.from === "spare");
  // Reserve and goal money is already outside the balance, so only spare money moves the cash flow line.
  const afterDays = forecast(afterState, { payments: spareUsed > 0 ? [{ date, amount: spareUsed }] : [] });
  const beforeSaving = forecastSaving(state);

  return {
    taken,
    uncovered,
    canAlsoUse: alsoUsable(state, request, uncovered),
    before: { days: forecast(state), saving: beforeSaving },
    after: {
      days: afterDays, saving: forecastSaving(afterState), state: afterState, safe: isSafe(state, afterDays),
    },
    extraPerMonth: extraToCatchUp(afterState, beforeSaving),
    gentler: type === "treat" && amount > spare
      ? { amountToday: spare, fullAmountOn: earliestSafeDate(state, amount) }
      : null,
  };
}

function alsoUsable(state: MoneyState, request: BreakRequest, uncovered: number): BreakPlan["canAlsoUse"] {
  if (uncovered <= 0) return null;
  if (request.type === "urgent" && !request.allowReserve && state.reserve.saved > 0) return "reserve";
  if (request.type === "treat" && !request.allowGoals && state.goals.some((goal) => goal.saved > 0)) return "goals";
  return null;
}

/** Smallest whole-rupee rise in monthly saving that puts every date back where it was. */
function extraToCatchUp(state: MoneyState, original: SavingForecast): number | null {
  const onTrack = (extra: number) => {
    const saving = forecastSaving(state, { monthlySaving: state.monthlySaving + extra });
    const inTime = (now: ISODate | null, before: ISODate | null) => before === null || (now !== null && now <= before);
    return inTime(saving.reserveFullOn, original.reserveFullOn)
      && saving.goals.every((goal, i) => inTime(goal.reachedOn, original.goals[i].reachedOn));
  };
  if (onTrack(0)) return 0;
  let high = Math.ceil(state.reserve.target - state.reserve.saved
    + state.goals.reduce((sum, goal) => sum + Math.max(0, goal.target - goal.saved), 0));
  if (!onTrack(high)) return null;
  let low = 0;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (onTrack(middle)) high = middle;
    else low = middle;
  }
  return high;
}
