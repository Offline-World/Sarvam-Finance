import { addDays, addMonths, type ISODate } from "./dates";
import { forecast, HORIZON_MONTHS, isBelowMinimum, lowestPoint, wholeRupeeHeadroom, type Day } from "./forecast";
import type { MoneyState } from "./types";

const SHORT_WINDOW_DAYS = 90;

export interface BalancePoint {
  date: ISODate;
  amount: number;
}

export interface ForecastSummary {
  firstBelow: BalancePoint | null;
  lowest: BalancePoint;
}

export interface ShortfallComparison {
  cause: "none" | "already_there" | "caused_by_this" | "brought_forward";
  firstNew: BalancePoint | null;
  before: ForecastSummary;
  after: ForecastSummary;
}

interface SafetyWindow {
  startsOn: ISODate;
  safeThrough: ISODate;
  warningThrough: ISODate;
}

/** One-off amounts due in the next 12 months, as a monthly average. Held income isn't counted. */
function datedPerMonth(state: MoneyState, direction: "in" | "out"): number {
  const through = annualEnd(state.today);
  const total = (state.dated ?? [])
    .filter((item) => item.direction === direction && !(direction === "in" && item.held) && item.date > state.today && item.date <= through)
    .reduce((sum, item) => sum + item.amount, 0);
  return Math.round(total / HORIZON_MONTHS);
}

export const monthlyDatedPayments = (state: MoneyState) => datedPerMonth(state, "out");

export function monthlyTakeHome(state: MoneyState): number {
  const recurring = state.recurring.reduce((total, item) => {
    if (item.direction !== "in" || (item.endsOn && item.endsOn <= state.today)) return total;
    return total + item.amount;
  }, 0);
  return recurring + datedPerMonth(state, "in");
}

export function annualEnd(startsOn: ISODate): ISODate {
  return addMonths(startsOn, HORIZON_MONTHS);
}

export function paymentWindow(startsOn: ISODate, shortWindow: boolean, lastInstalment?: ISODate): SafetyWindow {
  const annual = annualEnd(startsOn);
  if (lastInstalment) {
    const afterInstalment = addDays(lastInstalment, SHORT_WINDOW_DAYS);
    const safeThrough = afterInstalment > annual ? afterInstalment : annual;
    return { startsOn, safeThrough, warningThrough: safeThrough };
  }
  return {
    startsOn,
    safeThrough: shortWindow ? addDays(startsOn, SHORT_WINDOW_DAYS) : annual,
    warningThrough: annual,
  };
}

function balancePoint(day: Day): BalancePoint {
  return { date: day.date, amount: day.low };
}

export function summarizeForecast(days: Day[], minimum: number): ForecastSummary {
  const firstBelow = days.find((day) => isBelowMinimum(day.low, minimum));
  return { firstBelow: firstBelow ? balancePoint(firstBelow) : null, lowest: balancePoint(lowestPoint(days)) };
}

export function assessForecasts(state: MoneyState, before: Day[], after: Day[], window: SafetyWindow) {
  const { startsOn, safeThrough, warningThrough } = window;
  const minimum = state.minimumBalance;
  const baselineEnd = annualEnd(state.today);
  const existingShortfall = summarizeForecast(before.filter((day) => day.date <= baselineEnd), minimum);
  const relevantBefore = before.filter((day) => day.date >= startsOn && day.date <= warningThrough);
  const relevantAfter = after.filter((day) => day.date >= startsOn && day.date <= warningThrough);
  const beforeSummary = summarizeForecast(relevantBefore, minimum);
  const afterSummary = summarizeForecast(relevantAfter, minimum);
  const beforeByDate = new Map(relevantBefore.map((day) => [day.date, day.low]));
  const firstNew = relevantAfter.find((day) => {
    const previous = beforeByDate.get(day.date);
    if (previous === undefined) throw new Error(`Missing baseline balance for ${day.date}`);
    return !isBelowMinimum(previous, minimum) && isBelowMinimum(day.low, minimum);
  });
  let cause: ShortfallComparison["cause"] = beforeSummary.firstBelow ? "already_there" : "none";
  if (firstNew) {
    cause = relevantBefore.some((day) => day.date > firstNew.date && isBelowMinimum(day.low, minimum))
      ? "brought_forward" : "caused_by_this";
  }
  const safety = summarizeForecast(relevantAfter.filter((day) => day.date <= safeThrough), minimum);
  const warningDay = relevantAfter.find((day) => day.date > safeThrough && isBelowMinimum(day.low, minimum));
  return {
    ...window,
    existingShortfall,
    shortfall: {
      cause,
      firstNew: firstNew ? balancePoint(firstNew) : null,
      before: beforeSummary,
      after: afterSummary,
    } satisfies ShortfallComparison,
    safe: safety.firstBelow === null,
    lowest: safety.lowest,
    laterWarning: warningDay ? balancePoint(warningDay) : null,
  };
}

export function cashFlowSafety(state: MoneyState) {
  const takeHome = monthlyTakeHome(state);
  const shortWindow = paymentWindow(state.today, true);
  const before = forecast(state, { through: shortWindow.warningThrough });
  const horizonSpare = (through: ISODate) => wholeRupeeHeadroom(
    lowestPoint(before.filter((day) => day.date <= through)).low,
    state.minimumBalance,
  );
  const smallSpare = horizonSpare(shortWindow.safeThrough);
  const safeSpendingToday = smallSpare <= takeHome
    ? smallSpare
    : Math.max(Math.floor(takeHome), horizonSpare(shortWindow.warningThrough));
  const window = paymentWindow(state.today, safeSpendingToday <= takeHome);
  const after = before.map((day) => ({ ...day, low: day.low - safeSpendingToday }));
  const assessment = assessForecasts(state, before, after, window);
  return { takeHome, safeSpendingToday, ...assessment, lowest: assessment.existingShortfall.lowest };
}
