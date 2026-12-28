import { addMonths, type ISODate } from "./dates";
import { forecast, isSafe } from "./forecast";
import { forecastSaving, type SavingForecast } from "./goals";
import { mostSaving } from "./most-saving";
import { cashFlowSafety } from "./safety";
import type { Goal, MoneyState } from "./types";

/** Against 1 for all the other goals together. With 9 to 1, the sample's laptop comes a month later. */
const FIRST_SHARE = 99;
/** From July, a plan for the year is about the next one. */
const MONTHS_TO_PLAN_YEAR = 6;

/** What choosing a plan changes. Only fields the app already saves, so every page and the AI see it. */
export interface PlanChange {
  /** Everything saved each month, with the money from cuts already in the plan. */
  monthlySaving?: number;
  savingDay?: number;
  reserveTarget?: number;
  /** Each goal's share, by its ID. */
  shares?: Record<string, number>;
  billDay?: { id: string; day: number };
}

export interface PlannedGoal {
  id: string;
  name: string;
  target: number;
  wantedBy: ISODate;
  /** Null when it is never reached at this rate. */
  reachedOn: ISODate | null;
  inTime: boolean;
  /** Months earlier than now. Below zero is later, and null means one of the two dates never comes. */
  sooner: number | null;
}

export interface GoalPlan {
  id: "now" | "first" | "more" | "less";
  change: PlanChange;
  state: MoneyState;
  /** The goal this plan moves to the front, if it moves one. */
  firstGoal: string | null;
  reserveFullOn: ISODate | null;
  goals: PlannedGoal[];
  /** Never below the minimum in the next 12 months. */
  safe: boolean;
  /** What is in the bank when the year ends. Money moved to goals has left it. */
  bankAtYearEnd: number;
  freeToday: number;
}

export interface GoalPlans {
  kind: "goals";
  plans: GoalPlan[];
  /** Shown first: a plan that costs nothing, or how things are now. */
  suggested: GoalPlan["id"];
  /** The goal the plans are about. Null when there is only a reserve to fill. */
  focus: string | null;
  year: number;
  savedSoFar: number;
}

/** Shares that give one goal the money first. The others split the rest as they did before. */
export function goalFirst(goals: Goal[], id: string): Record<string, number> {
  const others = goals.reduce((sum, goal) => (goal.id === id ? sum : sum + goal.share), 0);
  const share = (goal: Goal) => (goal.id === id ? FIRST_SHARE : others > 0 ? goal.share / others : 0);
  return Object.fromEntries(goals.map((goal) => [goal.id, share(goal)]));
}

/**
 * The same numbers with a plan's change made. It is used for the preview and for saving, so they can't differ.
 * What is saved leaves out the money from cuts, because that is added again whenever the numbers are read.
 */
export function applyPlan(state: MoneyState, change: PlanChange, fromCuts = 0): MoneyState {
  const { monthlySaving, savingDay, reserveTarget, shares, billDay } = change;
  if (monthlySaving !== undefined && monthlySaving < fromCuts)
    throw new Error(`Saving ${monthlySaving} a month is less than the ${fromCuts} that cuts already add`);
  return {
    ...state,
    ...(monthlySaving !== undefined && { monthlySaving: Math.ceil(monthlySaving - fromCuts) }),
    ...(savingDay !== undefined && { savingDay }),
    ...(reserveTarget !== undefined && { reserve: { ...state.reserve, target: reserveTarget } }),
    ...(shares && { goals: state.goals.map((goal) => ({ ...goal, share: shares[goal.id] })) }),
    ...(billDay && {
      recurring: state.recurring.map((bill) => (bill.id === billDay.id ? { ...bill, day: billDay.day } : bill)),
    }),
  };
}

const isOpen = (goal: Goal) => goal.saved < goal.target;
const inTime = (reachedOn: ISODate | null, wantedBy: ISODate) => reachedOn !== null && reachedOn <= wantedBy;
const dateOf = (saving: SavingForecast, id: string) => saving.goals.find((goal) => goal.id === id)?.reachedOn ?? null;
const isSooner = (date: ISODate | null, than: ISODate | null) => date !== null && (than === null || date < than);

function monthsSooner(date: ISODate | null, than: ISODate | null): number | null {
  if (date === null || than === null) return null;
  const months = (one: ISODate) => Number(one.slice(0, 4)) * 12 + Number(one.slice(5, 7));
  return months(than) - months(date);
}

/** The late goal wanted soonest. When none is late, the goal wanted soonest. */
function goalToFocusOn(goals: Goal[], saving: SavingForecast): Goal | undefined {
  const open = goals.filter(isOpen);
  const late = open.filter((goal) => !inTime(dateOf(saving, goal.id), goal.wantedBy));
  const [soonest] = (late.length > 0 ? late : open.length > 0 ? open : goals).toSorted((a, b) =>
    a.wantedBy.localeCompare(b.wantedBy));
  return soonest;
}

/** Shares with this goal first, or undefined when that brings it no sooner. */
function helpfulShares(state: MoneyState, goal: Goal | undefined): PlanChange["shares"] {
  if (!goal || state.goals.length < 2) return undefined;
  const shares = goalFirst(state.goals, goal.id);
  const after = forecastSaving(applyPlan(state, { shares }));
  return isSooner(dateOf(after, goal.id), dateOf(forecastSaving(state), goal.id)) ? shares : undefined;
}

/** Up to three ways to reach the goals. Null when there is nothing to save for. */
export function goalPlans(state: MoneyState): GoalPlans | null {
  if (state.goals.length === 0 && state.reserve.target <= 0) return null;
  const now = forecastSaving(state);
  const focus = goalToFocusOn(state.goals, now);
  const year = Number(addMonths(state.today, MONTHS_TO_PLAN_YEAR).slice(0, 4));

  const build = (id: GoalPlan["id"], change: PlanChange): GoalPlan => {
    const next = applyPlan(state, change);
    const saving = forecastSaving(next);
    return {
      id,
      change,
      state: next,
      firstGoal: change.shares && focus ? focus.name : null,
      reserveFullOn: saving.reserveFullOn,
      goals: next.goals.map(({ id: goalId, name, target, wantedBy }) => {
        const reachedOn = dateOf(saving, goalId);
        const sooner = monthsSooner(reachedOn, dateOf(now, goalId));
        return { id: goalId, name, target, wantedBy, reachedOn, inTime: inTime(reachedOn, wantedBy), sooner };
      }),
      safe: isSafe(next, forecast(next)),
      bankAtYearEnd: forecast(next, { through: `${year}-12-31` }).at(-1)!.balance,
      freeToday: cashFlowSafety(next).safeSpendingToday,
    };
  };

  const plans = [build("now", {})];
  // With nothing left to fill, no money ever moves, so any monthly amount would look safe.
  if (state.goals.some(isOpen) || state.reserve.saved < state.reserve.target) {
    const shares = helpfulShares(state, focus);
    if (shares) plans.push(build("first", { shares }));
    const monthlySaving = mostSaving(state);
    if (monthlySaving > state.monthlySaving) {
      const more = build("more", { monthlySaving, shares: helpfulShares({ ...state, monthlySaving }, focus) });
      const helps = isSooner(more.reserveFullOn, now.reserveFullOn)
        || more.goals.some(({ id, reachedOn }) => isSooner(reachedOn, dateOf(now, id)));
      if (helps) plans.push(more);
    // More is moved to goals than there is money for, so none of today's dates hold. This is what can be saved.
    } else if (monthlySaving > 0 && monthlySaving < state.monthlySaving && !plans[0].safe) {
      plans.push(build("less", { monthlySaving }));
    }
  }

  const late = (plan: GoalPlan) => plan.goals.filter((goal) => !goal.inTime).length;
  const offered = plans.filter((plan) => plan.id === "now" || plan.safe);
  const first = offered.find((plan) => plan.id === "first");
  return {
    kind: "goals",
    plans: offered,
    suggested: offered.some(({ id }) => id === "less") ? "less" : first && late(first) <= late(plans[0]) ? "first" : "now",
    focus: focus?.id ?? null,
    year,
    savedSoFar: state.goals.reduce((sum, goal) => sum + goal.saved, state.reserve.saved),
  };
}
