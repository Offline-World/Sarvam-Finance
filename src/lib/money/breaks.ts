import type { ISODate } from "./dates";
import { earliestSafeDate, forecast, isSafe, lowestPoint, wholeRupeeHeadroom, type Day } from "./forecast";
import { forecastSaving, type SavingForecast } from "./goals";
import { annualEnd, assessForecasts, monthlyTakeHome, paymentWindow, type BalancePoint, type ForecastSummary, type ShortfallComparison } from "./safety";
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
  /** Affordable extra monthly saving, capped at the amount needed to restore the dates. */
  extraPerMonth: number | null;
  /** Extra monthly saving that restores every original date. Null if nothing can. */
  extraToRestoreDates: number | null;
  catchUpSaving: SavingForecast;
  safeThrough: ISODate;
  warningThrough: ISODate;
  existingShortfall: ForecastSummary;
  shortfall: ShortfallComparison;
  laterWarning: BalancePoint | null;
  /** Tightest day while the payment is being checked. */
  lowest: BalancePoint;
  /** Treat only: ways to do it without touching goals. */
  gentler: { amountToday: number; fullAmountOn: ISODate | null } | null;
}

/**
 * Decide where an unplanned payment comes from.
 *   emergency: spare money, reserve, goals
 *   urgent:    spare money, goals, and the reserve only if agreed
 *   treat:     spare money, and goals only if agreed; never the reserve
 * Goals wanted latest are used first. This preview handles payments made today.
 */
export function planBreak(state: MoneyState, request: BreakRequest): BreakPlan {
  if (!Number.isFinite(request.amount) || request.amount <= 0) throw new Error("The amount must be a finite number more than zero");
  const { type, amount, date } = request;
  if (date !== state.today) throw new Error("Only payments made today are supported");
  const shortWindow = type === "emergency" || amount <= monthlyTakeHome(state);
  const window = paymentWindow(date, shortWindow);
  const beforeDays = forecast(state, { through: window.warningThrough });
  const checkDays = beforeDays.filter((day) => day.date <= window.safeThrough);
  const spare = wholeRupeeHeadroom(lowestPoint(checkDays).low, state.minimumBalance);

  const fromReserve: Taken = { from: "reserve", name: "Emergency reserve", amount: state.reserve.saved };
  const fromGoals: Taken[] = [...state.goals]
    .sort((a, b) => b.wantedBy.localeCompare(a.wantedBy))
    .map((goal) => ({ from: "goal", goalId: goal.id, name: goal.name, amount: goal.saved }));
  const sources: Record<BreakType, Taken[]> = {
    emergency: [fromReserve, ...fromGoals],
    urgent: [...fromGoals, ...(request.allowReserve ? [fromReserve] : [])],
    treat: request.allowGoals ? fromGoals : [],
  };

  const preview = (cash: number) => {
    const spareUsed = Math.min(cash, amount);
    const taken: Taken[] = spareUsed > 0 ? [{ from: "spare", name: "Spare money", amount: spareUsed }] : [];
    let uncovered = amount - spareUsed;
    for (const source of sources[type]) {
      const used = Math.min(source.amount, uncovered);
      if (used > 0) taken.push({ ...source, amount: used });
      uncovered -= used;
    }

    const usedFrom = (match: (item: Taken) => boolean) =>
      taken.filter(match).reduce((sum, item) => sum + item.amount, 0);
    const afterState: MoneyState = {
      ...state,
      balance: state.balance - spareUsed,
      reserve: { ...state.reserve, saved: state.reserve.saved - usedFrom((t) => t.from === "reserve") },
      goals: state.goals.map((goal) => ({ ...goal, saved: goal.saved - usedFrom((t) => t.goalId === goal.id) })),
    };
    const afterDays = forecast(afterState, { through: window.warningThrough });
    return { taken, uncovered, afterState, afterDays };
  };

  const safe = (days: Day[]) => isSafe(state, days.filter((day) => day.date <= window.safeThrough));
  let funding = preview(spare);
  if (spare > 0 && !safe(funding.afterDays)) {
    // Withdrawals can restart saving. Shifting a rupee out of cash adds at most a rupee to future refills.
    let low = 0;
    let high = spare - 1;
    funding = preview(low);
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      const candidate = preview(middle);
      if (safe(candidate.afterDays)) {
        low = middle;
        funding = candidate;
      } else {
        high = middle - 1;
      }
    }
  }
  const { taken, uncovered, afterState, afterDays } = funding;
  const beforeSaving = forecastSaving(state);
  const extraToRestoreDates = extraToCatchUp(afterState, beforeSaving);
  const restoredCap = extraToRestoreDates ?? remainingSavings(afterState);
  const extraPerMonth = affordableCatchUp(afterState, restoredCap);
  const assessment = assessForecasts(state, beforeDays, afterDays, window);

  return {
    taken,
    uncovered,
    canAlsoUse: alsoUsable(state, request, uncovered),
    before: { days: beforeDays, saving: beforeSaving },
    after: {
      days: afterDays, saving: forecastSaving(afterState), state: afterState, safe: assessment.safe,
    },
    extraPerMonth,
    extraToRestoreDates,
    catchUpSaving: forecastSaving(afterState, { monthlySaving: afterState.monthlySaving + extraPerMonth }),
    safeThrough: assessment.safeThrough,
    warningThrough: assessment.warningThrough,
    existingShortfall: assessment.existingShortfall,
    shortfall: assessment.shortfall,
    laterWarning: assessment.laterWarning,
    lowest: assessment.lowest,
    gentler: type === "treat" && amount > spare
      ? { amountToday: spare, fullAmountOn: earliestSafeDate(state, amount, {}, (on) => paymentWindow(on, shortWindow).safeThrough) }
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
  let high = remainingSavings(state);
  if (!onTrack(high)) return null;
  let low = 0;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (onTrack(middle)) high = middle;
    else low = middle;
  }
  return high;
}

function remainingSavings(state: MoneyState): number {
  return Math.ceil(Math.max(0, state.reserve.target - state.reserve.saved)
    + state.goals.reduce((sum, goal) => sum + Math.max(0, goal.target - goal.saved), 0));
}

function affordableCatchUp(state: MoneyState, limit: number): number {
  if (limit <= 0) return 0;
  const through = annualEnd(state.today);
  const onTrack = (extra: number) => {
    const days = forecast({ ...state, monthlySaving: state.monthlySaving + extra }, { through });
    return isSafe(state, days);
  };
  if (onTrack(limit)) return limit;
  if (!onTrack(0)) return 0;
  let low = 0;
  let high = limit;
  while (high - low > 1) {
    const middle = Math.floor((high + low) / 2);
    if (onTrack(middle)) low = middle;
    else high = middle;
  }
  return low;
}
