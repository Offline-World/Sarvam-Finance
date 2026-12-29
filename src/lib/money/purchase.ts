import { addMonths, type ISODate } from "./dates";
import { earliestSafeDate, forecast, isSafe } from "./forecast";
import { forecastSaving } from "./goals";
import { assessForecasts, monthlyTakeHome, paymentWindow, type BalancePoint, type ForecastSummary, type ShortfallComparison } from "./safety";
import { daysLater, findCuts } from "./savings";
import type { Cut, MoneyState, Payment } from "./types";

const MAX_PAUSE_MONTHS = 24;

/** What the money is for. A trip isn't bought, and neither is a gift someone gives or a fee they pay. */
export const PURPOSES = ["buy", "go", "give", "pay"] as const;
export type Purpose = (typeof PURPOSES)[number];

export interface PurchaseRequest {
  price: number;
  /** Only changes the words. Missing means it is bought. */
  purpose?: Purpose;
  cheaperPrice?: number;
  /** Terms as quoted to the user. */
  emi?: { months: number; perMonth: number; payToday: number };
  goalId?: string;
  allowPause?: boolean;
  allowCuts?: boolean;
  maxTotalCost?: number;
  /** A day the person picked themselves, compared with the days found for them. */
  payOn?: ISODate;
}

/**
 * payNow   pay today, pausing goal savings if needed
 * wait     pay on the first safe date with goals untouched
 * saveUp   pause goal savings and pay as soon as that makes it safe
 * emi      the quoted instalments
 * cheaper  the lower-priced choice, today if safe, otherwise by saving up
 * withCuts pay today and cut up to 3 flexible expenses
 * onDate   pay on the day the person picked, pausing goal savings if needed
 */
export type OptionKind = "payNow" | "wait" | "saveUp" | "emi" | "cheaper" | "withCuts" | "onDate";

export interface PurchaseOption {
  kind: OptionKind;
  safe: boolean;
  payments: Payment[];
  /** What leaves the balance: the payments, less any goal money used. */
  cashPayments: Payment[];
  totalCost: number;
  lowest: { date: ISODate; amount: number };
  pausedMonths: number;
  cuts: Cut[];
  goalMoneyUsed: number;
  safeThrough: ISODate;
  warningThrough: ISODate;
  existingShortfall: ForecastSummary;
  shortfall: ShortfallComparison;
  laterWarning: BalancePoint | null;
  /** Days each goal slips. Null when the goal is never reached. */
  goalDelays: { id: string; name: string; days: number | null }[];
}

/** Instalments that add up to less than the price can't be a real offer. */
export function coversPrice(emi: NonNullable<PurchaseRequest["emi"]>, price: number): boolean {
  // Each instalment may have been rounded down to a whole rupee.
  return emi.payToday + emi.months * emi.perMonth >= price - emi.months;
}

/**
 * Whether an EMI is checked past the last payout in the plan. Someone paid by the week has a list of payouts,
 * not a monthly amount, and after the last one every day would look short.
 */
export function outlastsPay(
  { today, dated = [], recurring = [] }: Pick<MoneyState, "today" | "dated"> & Partial<Pick<MoneyState, "recurring">>,
  { months }: NonNullable<PurchaseRequest["emi"]>,
): boolean {
  if (recurring.some((item) => item.direction === "in")) return false;
  const last = dated.filter((item) => item.direction === "in" && !item.held).reduce((latest, { date }) => (date > latest ? date : latest), "");
  return last !== "" && paymentWindow(today, false, addMonths(today, months)).safeThrough > last;
}

/** Compare every way to buy it. Safe options first, best at the top. */
export function comparePurchase(state: MoneyState, request: PurchaseRequest): PurchaseOption[] {
  const { price, cheaperPrice, emi } = request;
  if (!Number.isFinite(price) || price <= 0) throw new Error("The price must be more than zero");
  if (cheaperPrice !== undefined && !(cheaperPrice > 0 && cheaperPrice < price))
    throw new Error("The cheaper price must be above zero and below the full price");
  if (emi && !(Number.isSafeInteger(emi.months) && emi.months > 0 && Number.isFinite(emi.perMonth)
    && emi.perMonth > 0 && Number.isFinite(emi.payToday) && emi.payToday >= 0))
    throw new Error("EMI needs a whole number of months and a monthly amount above zero");

  const goal = request.goalId === undefined ? undefined : state.goals.find((item) => item.id === request.goalId);
  if (!goal && request.goalId !== undefined) throw new Error("Purchase goal does not exist");
  const context: PurchaseContext = {
    baseline: state,
    state: goal ? { ...state, goals: state.goals.filter((item) => item.id !== goal.id) } : state,
    goalMoney: goal?.saved ?? 0,
    shortWindow: price <= monthlyTakeHome(state),
    maxPause: request.allowPause === false ? 0 : MAX_PAUSE_MONTHS,
  };
  const today = (amount: number): Payment[] => [{ date: state.today, amount }];
  const options: PurchaseOption[] = [withPause(context, "payNow", today(price))];

  const waitDate = findPurchaseDate(context, price, 0);
  if (waitDate && waitDate > state.today) options.push(describe(context, "wait", [{ date: waitDate, amount: price }]));

  const saved = saveUp(context, "saveUp", price);
  if (saved && saved.payments[0].date > state.today && saved.payments[0].date !== waitDate) options.push(saved);

  const { payOn } = request;
  // When another option already pays in full that day, it is the answer for that day too.
  if (payOn && payOn > state.today && !options.some(({ payments }) => payments[0].date === payOn)) {
    options.push(withPause(context, "onDate", [{ date: payOn, amount: price }]));
  }

  if (emi) {
    const instalments = Array.from({ length: emi.months }, (_, i) => ({
      date: addMonths(state.today, i + 1), amount: emi.perMonth,
    }));
    options.push(withPause(context, "emi", emi.payToday > 0 ? [...today(emi.payToday), ...instalments] : instalments));
  }
  if (cheaperPrice !== undefined) {
    const now = withPause(context, "cheaper", today(cheaperPrice));
    options.push(now.safe ? now : saveUp(context, "cheaper", cheaperPrice) ?? now);
  }
  const payNow = today(price);
  if (request.allowCuts !== false && !passes(context, "payNow", payNow, 0)) {
    const cuts = findCuts(context.state, payNow, (candidate) => passes(context, "withCuts", payNow, 0, candidate));
    if (cuts) options.push(describe(context, "withCuts", payNow, 0, cuts));
  }
  return options.filter((option) => request.maxTotalCost === undefined || option.totalCost <= request.maxTotalCost).sort(byRank);
}

interface PurchaseContext {
  baseline: MoneyState;
  state: MoneyState;
  goalMoney: number;
  shortWindow: boolean;
  maxPause: number;
}

function longestDelay(option: PurchaseOption): number {
  return option.goalDelays.reduce((longest, goal) => Math.max(longest, goal.days ?? 0), 0);
}

function byRank(a: PurchaseOption, b: PurchaseOption): number {
  return Number(b.safe) - Number(a.safe)
    || Number(a.laterWarning !== null) - Number(b.laterWarning !== null)
    || Number(a.cuts.length > 0) - Number(b.cuts.length > 0)
    || a.totalCost - b.totalCost
    || longestDelay(a) - longestDelay(b)
    || a.payments[0].date.localeCompare(b.payments[0].date);
}

function schedule(context: PurchaseContext, kind: OptionKind, quoted: Payment[]) {
  let remainingGoalMoney = context.goalMoney;
  const payments = quoted.map((payment) => {
    const funded = Math.min(payment.amount, remainingGoalMoney);
    remainingGoalMoney -= funded;
    return { date: payment.date, amount: payment.amount - funded };
  });
  const window = paymentWindow(quoted[0].date, context.shortWindow, kind === "emi" ? quoted.at(-1)!.date : undefined);
  return { payments, window, goalMoneyUsed: context.goalMoney - remainingGoalMoney };
}

function passes(context: PurchaseContext, kind: OptionKind, quoted: Payment[], pausedMonths: number, cuts: Cut[] = []): boolean {
  const { payments, window } = schedule(context, kind, quoted);
  const days = forecast(context.state, { payments, pausedMonths, cuts, through: window.safeThrough });
  return isSafe(context.state, days.filter((day) => day.date >= window.startsOn && day.date <= window.safeThrough));
}

/** Use the shortest pause in goal savings that makes the payments safe. */
function withPause(context: PurchaseContext, kind: OptionKind, payments: Payment[]): PurchaseOption {
  for (let months = 0; months <= context.maxPause; months++) {
    if (passes(context, kind, payments, months)) return describe(context, kind, payments, months);
  }
  return describe(context, kind, payments);
}

function findPurchaseDate(context: PurchaseContext, amount: number, pausedMonths: number): ISODate | null {
  return earliestSafeDate(context.state, Math.max(0, amount - context.goalMoney), { pausedMonths },
    (date) => paymentWindow(date, context.shortWindow).safeThrough);
}

function saveUp(context: PurchaseContext, kind: OptionKind, amount: number): PurchaseOption | null {
  let best: { date: ISODate; months: number } | null = null;
  for (let months = 1; months <= context.maxPause; months++) {
    const date = findPurchaseDate(context, amount, months);
    if (date && (!best || date < best.date)) best = { date, months };
  }
  return best && describe(context, kind, [{ date: best.date, amount }], best.months);
}

function describe(
  context: PurchaseContext, kind: OptionKind, quoted: Payment[], pausedMonths = 0, cuts: Cut[] = [],
): PurchaseOption {
  const { payments, window, goalMoneyUsed } = schedule(context, kind, quoted);
  const through = window.warningThrough;
  const baseline = forecast(context.baseline, { through });
  const days = forecast(context.state, { payments, pausedMonths, cuts, through });
  const assessment = assessForecasts(context.baseline, baseline, days, window);
  const before = new Map(forecastSaving(context.baseline).goals.map((goal) => [goal.id, goal.reachedOn]));
  const after = forecastSaving(context.state, { pausedMonths }).goals;
  return {
    ...assessment,
    kind,
    payments: quoted,
    cashPayments: payments,
    totalCost: quoted.reduce((sum, payment) => sum + payment.amount, 0),
    pausedMonths,
    cuts,
    goalMoneyUsed,
    goalDelays: after.map((goal) => ({
      id: goal.id, name: goal.name, days: daysLater(before.get(goal.id) ?? null, goal.reachedOn),
    })),
  };
}
