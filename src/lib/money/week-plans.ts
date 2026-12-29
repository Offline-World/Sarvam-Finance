import { addDays, daysBetween, type ISODate } from "./dates";
import { checkDay, firstShortDay, isStaffPay, mostToPay, withDated, type DayCheck } from "./dispatch";
import { forecast, isSafe } from "./forecast";
import { forecastSaving } from "./goals";
import { applyPlan, goalPlans, type PlanChange } from "./plans";
import { cashFlowSafety } from "./safety";
import { monthlySurplus } from "./savings";
import { compareSlowWeek } from "./slow-week";
import type { Dated, MoneyState } from "./types";

const DAYS_A_WEEK = 7;
/** A lender may agree to a few days, not to another month. */
const MOST_DAYS_LATER = 7;
const SAVING_STEP = 100;

export interface SlowWeekPlan {
  id: "now" | "move" | "cushion";
  change: PlanChange;
  state: MoneyState;
  /** The same plan in a week with less work. */
  slowState: MoneyState;
  tightest: DayCheck;
  safe: boolean;
  /** In a usual week. */
  freeToday: number;
  moved: { name: string; from: number; to: number } | null;
  cushion: { monthly: number; day: number; target: number; fullOn: ISODate | null } | null;
}

export interface SlowWeekPlans {
  kind: "slowWeek";
  plans: SlowWeekPlan[];
  suggested: SlowWeekPlan["id"];
  usualPay: number;
  slowPay: number;
  through: ISODate;
}

const upcoming = (state: MoneyState, direction: Dated["direction"]) =>
  (state.dated ?? [])
    .filter((item) => item.direction === direction && item.date > state.today)
    .toSorted((a, b) => a.date.localeCompare(b.date));

function isPaidWeekly(state: MoneyState): boolean {
  const [first, second] = upcoming(state, "in").filter((item) => !item.held);
  return second !== undefined && daysBetween(first.date, second.date) <= DAYS_A_WEEK;
}

const survivesSlowWeek = (state: MoneyState) =>
  compareSlowWeek(state)?.slow.firstShort === null && isSafe(state, forecast(state));

/** The smallest move of one bill that gets through a slow week. Null when none does. */
function billToMove(state: MoneyState): { id: string; name: string; from: number; to: number } | null {
  const bills = state.recurring.filter((bill) => bill.direction === "out");
  for (let later = 1; later <= MOST_DAYS_LATER; later++)
    for (const { id, name, day: from } of bills) {
      const to = from + later;
      if (to > 31) continue;
      if (survivesSlowWeek(applyPlan(state, { billDay: { id, day: to } }))) return { id, name, from, to };
    }
  return null;
}

/** The most that can be put aside after the month's last bill and still get through a slow week, up to one full week's pay. */
function cushionFor(state: MoneyState, base: PlanChange, weekPay: number): PlanChange | null {
  if (state.goals.length > 0 || state.reserve.target > 0) return null;
  const savingDay = applyPlan(state, base).recurring
    .reduce((last, bill) => (bill.direction === "out" ? Math.max(last, bill.day) : last), 1);
  const tried = (monthlySaving: number): PlanChange => ({ ...base, monthlySaving, savingDay, reserveTarget: weekPay });
  let most = 0;
  while (most + SAVING_STEP <= monthlySurplus(state) && survivesSlowWeek(applyPlan(state, tried(most + SAVING_STEP))))
    most += SAVING_STEP;
  return most > state.monthlySaving ? tried(most) : null;
}

/** Ways to pay every bill in a week with less work. Null for anyone who isn't paid by the week. */
export function slowWeekPlans(state: MoneyState): SlowWeekPlans | null {
  if (!isPaidWeekly(state)) return null;
  const week = compareSlowWeek(state)!;
  const usualPay = week.usual.payoutAmount;
  const safeNow = survivesSlowWeek(state);
  const move = safeNow ? null : billToMove(state);

  const build = (id: SlowWeekPlan["id"], change: PlanChange): SlowWeekPlan => {
    const next = applyPlan(state, change);
    const { slow, payoutId } = compareSlowWeek(next)!;
    const { monthlySaving: monthly, savingDay: day, reserveTarget: target } = change;
    return {
      id,
      change,
      state: next,
      slowState: withDated(next, payoutId, { amount: slow.payoutAmount }),
      tightest: slow.tightest,
      safe: slow.firstShort === null,
      freeToday: cashFlowSafety(next).safeSpendingToday,
      moved: change.billDay ? move : null,
      cushion: monthly !== undefined && day !== undefined && target !== undefined
        ? { monthly, day, target, fullOn: forecastSaving(next).reserveFullOn }
        : null,
    };
  };

  const moving: PlanChange = move ? { billDay: { id: move.id, day: move.to } } : {};
  const cushion = safeNow || move ? cushionFor(state, moving, usualPay) : null;
  return {
    kind: "slowWeek",
    plans: [build("now", {}), ...(move ? [build("move", moving)] : []), ...(cushion ? [build("cushion", cushion)] : [])],
    suggested: move ? "move" : "now",
    usualPay,
    slowPay: week.slow.payoutAmount,
    through: week.through,
  };
}

export interface PaymentPlan {
  id: "now" | "parts" | "after";
  state: MoneyState;
  /** When the payment that can move is made, and how much each time. */
  pays: { date: ISODate; amount: number }[];
  /** What is left once the last payment has gone. */
  payday: DayCheck;
  safe: boolean;
  /** On the day after the buyer should pay, with and without that money. */
  later: { paid: number; unpaid: number } | null;
}

export interface PaymentPlans {
  kind: "payments";
  plans: PaymentPlan[];
  suggested: PaymentPlan["id"];
  /** The payment everything has to be ready for. */
  last: Dated;
  /** The payment that can move. Never staff pay. Null when nothing else goes out first. */
  movable: Dated | null;
  /** The money the later payment depends on. */
  buyer: Dated | null;
  /** The day after the buyer should pay. */
  laterOn: ISODate | null;
}

/** Ways to order the payments when they don't all fit. Null when nothing with a date is short. */
export function paymentPlans(state: MoneyState): PaymentPlans | null {
  const outgoing = upcoming(state, "out");
  const last = outgoing.at(-1);
  if (!last || !firstShortDay(state, last.date)) return null;
  const movable = outgoing.slice(0, -1).find((item) => !isStaffPay(item)) ?? null;
  const buyer = upcoming(state, "in").find((item) => item.date > last.date) ?? null;
  const laterOn = buyer && addDays(buyer.date, 1);

  const build = (id: PaymentPlan["id"], next: MoneyState, pays: PaymentPlan["pays"]): PaymentPlan => {
    const left = (held: boolean) => checkDay(withDated(next, buyer!.id, { held }), laterOn!).left;
    return {
      id,
      state: next,
      pays,
      payday: checkDay(next, last.date),
      safe: firstShortDay(next, last.date) === null,
      later: buyer && { paid: left(false), unpaid: left(true) },
    };
  };

  const plans = [build("now", state, movable ? [{ date: movable.date, amount: movable.amount }] : [])];
  if (movable && laterOn) {
    const first = Math.floor(mostToPay(state, movable.id, last.date));
    const rest = { ...movable, id: `${movable.id}-rest`, amount: movable.amount - first, date: laterOn };
    if (first > 0) {
      const cut = withDated(state, movable.id, { amount: first });
      plans.push(build("parts", { ...cut, dated: [...cut.dated!, rest] }, [
        { date: movable.date, amount: first },
        { date: laterOn, amount: rest.amount },
      ]));
    }
    plans.push(build("after", withDated(state, movable.id, { date: laterOn }), [{ date: laterOn, amount: movable.amount }]));
  }
  return {
    kind: "payments",
    plans,
    suggested: plans.some((plan) => plan.id === "parts" && plan.safe) ? "parts" : "now",
    last,
    movable,
    buyer,
    laterOn,
  };
}

/** The plans that fit these numbers, whoever they belong to. Null when there is nothing to plan yet. */
export function plansFor(state: MoneyState) {
  return paymentPlans(state) ?? slowWeekPlans(state) ?? goalPlans(state);
}
