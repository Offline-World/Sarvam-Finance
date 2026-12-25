import { addMonths, type ISODate } from "./dates";
import { earliestSafeDate, forecast, isSafe, lowestPoint } from "./forecast";
import { forecastSaving } from "./goals";
import { daysLater, findCuts } from "./savings";
import type { Cut, MoneyState, Payment } from "./types";

const MAX_PAUSE_MONTHS = 24;

export interface PurchaseRequest {
  price: number;
  cheaperPrice?: number;
  /** Terms as quoted to the user. */
  emi?: { months: number; perMonth: number; payToday: number };
}

/**
 * payNow   pay today, pausing goal savings if needed
 * wait     pay on the first safe date with goals untouched
 * saveUp   pause goal savings and pay as soon as that makes it safe
 * emi      the quoted instalments
 * cheaper  the lower-priced choice, today if safe, otherwise by saving up
 * withCuts pay today and cut up to 3 flexible expenses
 */
export type OptionKind = "payNow" | "wait" | "saveUp" | "emi" | "cheaper" | "withCuts";

export interface PurchaseOption {
  kind: OptionKind;
  safe: boolean;
  payments: Payment[];
  totalCost: number;
  lowest: { date: ISODate; amount: number };
  pausedMonths: number;
  cuts: Cut[];
  /** Days each goal slips. Null when the goal is never reached. */
  goalDelays: { id: string; name: string; days: number | null }[];
}

/** Compare every way to buy it. Safe options first, best at the top. */
export function comparePurchase(state: MoneyState, request: PurchaseRequest): PurchaseOption[] {
  const { price, cheaperPrice, emi } = request;
  if (!(price > 0)) throw new Error("The price must be more than zero");
  if (cheaperPrice !== undefined && !(cheaperPrice > 0 && cheaperPrice < price))
    throw new Error("The cheaper price must be above zero and below the full price");
  if (emi && !(Number.isInteger(emi.months) && emi.months > 0 && emi.perMonth > 0 && emi.payToday >= 0))
    throw new Error("EMI needs a whole number of months and a monthly amount above zero");

  const today = (amount: number): Payment[] => [{ date: state.today, amount }];
  const options: PurchaseOption[] = [withPause(state, "payNow", today(price))];

  const waitDate = earliestSafeDate(state, price);
  if (waitDate && waitDate > state.today) options.push(describe(state, "wait", [{ date: waitDate, amount: price }]));

  const saved = saveUp(state, "saveUp", price);
  if (saved && saved.payments[0].date > state.today && saved.payments[0].date !== waitDate) options.push(saved);

  if (emi) {
    const instalments = Array.from({ length: emi.months }, (_, i) => ({
      date: addMonths(state.today, i + 1), amount: emi.perMonth,
    }));
    options.push(withPause(state, "emi", emi.payToday > 0 ? [...today(emi.payToday), ...instalments] : instalments));
  }
  if (cheaperPrice !== undefined) {
    const now = withPause(state, "cheaper", today(cheaperPrice));
    options.push(now.safe ? now : saveUp(state, "cheaper", cheaperPrice) ?? now);
  }
  if (!isSafe(state, forecast(state, { payments: today(price) }))) {
    const cuts = findCuts(state, today(price));
    if (cuts) options.push(describe(state, "withCuts", today(price), 0, cuts));
  }
  return options.sort(byRank);
}

function byRank(a: PurchaseOption, b: PurchaseOption): number {
  return Number(b.safe) - Number(a.safe)
    || Number(a.cuts.length > 0) - Number(b.cuts.length > 0)
    || a.totalCost - b.totalCost
    || a.payments[0].date.localeCompare(b.payments[0].date);
}

/** Use the shortest pause in goal savings that makes the payments safe. */
function withPause(state: MoneyState, kind: OptionKind, payments: Payment[]): PurchaseOption {
  for (let months = 0; months <= MAX_PAUSE_MONTHS; months++) {
    if (isSafe(state, forecast(state, { payments, pausedMonths: months }))) return describe(state, kind, payments, months);
  }
  return describe(state, kind, payments);
}

function saveUp(state: MoneyState, kind: OptionKind, amount: number): PurchaseOption | null {
  let best: { date: ISODate; months: number } | null = null;
  for (let months = 1; months <= MAX_PAUSE_MONTHS; months++) {
    const date = earliestSafeDate(state, amount, { pausedMonths: months });
    if (date && (!best || date < best.date)) best = { date, months };
  }
  return best && describe(state, kind, [{ date: best.date, amount }], best.months);
}

function describe(
  state: MoneyState, kind: OptionKind, payments: Payment[], pausedMonths = 0, cuts: Cut[] = [],
): PurchaseOption {
  const days = forecast(state, { payments, pausedMonths, cuts });
  const lowest = lowestPoint(days);
  const before = forecastSaving(state).goals;
  const after = forecastSaving(state, { pausedMonths }).goals;
  return {
    kind,
    safe: isSafe(state, days),
    payments,
    totalCost: payments.reduce((sum, payment) => sum + payment.amount, 0),
    lowest: { date: lowest.date, amount: Math.floor(lowest.low) },
    pausedMonths,
    cuts,
    goalDelays: before.map((goal, i) => ({
      id: goal.id, name: goal.name, days: daysLater(goal.reachedOn, after[i].reachedOn),
    })),
  };
}
