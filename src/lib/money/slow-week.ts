import { addDays, type ISODate } from "./dates";
import { firstShortDay, withDated, type DayCheck } from "./dispatch";
import { forecast, lowestPoint, type Day } from "./forecast";
import type { Dated, MoneyState } from "./types";

/** Default slow-week drop for the delivery rider demo (PLAN.md Section 6). */
export const DEFAULT_SLOW_WEEK_DROP = 1_500;
/** Default days after the next payout to watch (covers rent on 5th and EMI on 10th). */
export const DEFAULT_WATCH_DAYS = 25;

export interface WeekBoardSummary {
  payoutAmount: number;
  tightest: DayCheck;
  firstShort: DayCheck | null;
  days: Day[];
}

export interface SlowWeekComparison {
  payoutId: string;
  payoutDate: ISODate;
  drop: number;
  through: ISODate;
  usual: WeekBoardSummary;
  slow: WeekBoardSummary;
  /** Extra rupees needed to keep the minimum through `through` in the slow week (0 when safe). */
  bufferNeeded: number;
}

export interface SlowWeekOptions {
  /** Which upcoming payout drops. Defaults to the earliest future dated income. */
  payoutId?: string;
  /** How much less the payout is. Defaults to ₹1,500. */
  drop?: number;
  /** What the payout is instead, when that is what they said. Counts before `drop`. */
  payout?: number;
  /** Last day to check. Defaults to 25 days after the chosen payout. */
  through?: ISODate;
}

function summarize(state: MoneyState, payoutAmount: number, through: ISODate): WeekBoardSummary {
  const days = forecast(state, { through });
  const lowest = lowestPoint(days);
  const tightest: DayCheck = {
    date: lowest.date,
    left: lowest.low,
    short: Math.max(0, state.minimumBalance - lowest.low),
  };
  return {
    payoutAmount,
    tightest,
    firstShort: firstShortDay(state, through),
    days,
  };
}

function findPayout(state: MoneyState, payoutId?: string): Dated | null {
  const upcoming = (state.dated ?? [])
    .filter((item) => item.direction === "in" && !item.held && item.date > state.today)
    .toSorted((a, b) => a.date.localeCompare(b.date));
  if (payoutId !== undefined) {
    return upcoming.find((item) => item.id === payoutId) ?? null;
  }
  return upcoming[0] ?? null;
}

/**
 * Compares a delivery rider's usual next payout against a slow week (`drop` less).
 * Returns `null` when there is no upcoming unheld dated payout to reduce.
 */
export function compareSlowWeek(
  state: MoneyState,
  options: SlowWeekOptions = {},
): SlowWeekComparison | null {
  const payout = findPayout(state, options.payoutId);
  if (!payout) return null;

  const rawDrop = options.drop ?? DEFAULT_SLOW_WEEK_DROP;
  if (!Number.isFinite(rawDrop) || rawDrop < 0) {
    throw new Error("Slow-week drop must be a non-negative finite number");
  }

  if (options.payout !== undefined && !(Number.isFinite(options.payout) && options.payout >= 0)) {
    throw new Error("Slow-week payout must be a non-negative finite number");
  }

  const slowAmount = options.payout ?? Math.max(0, payout.amount - rawDrop);
  const drop = payout.amount - slowAmount;
  const through = options.through ?? addDays(payout.date, DEFAULT_WATCH_DAYS);
  if (through < state.today) {
    throw new Error(`${through} is before today (${state.today})`);
  }

  const slowState = withDated(state, payout.id, { amount: slowAmount });
  const usual = summarize(state, payout.amount, through);
  const slow = summarize(slowState, slowAmount, through);

  return {
    payoutId: payout.id,
    payoutDate: payout.date,
    drop,
    through,
    usual,
    slow,
    bufferNeeded: slow.tightest.short,
  };
}
