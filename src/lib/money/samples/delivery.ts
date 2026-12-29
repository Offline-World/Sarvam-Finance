import { addDays, type ISODate } from "../dates";
import { weekdayOf } from "../weekdays";
import { SAMPLE_TODAY } from "../sample";
import type { MoneyState } from "../types";

export const USUAL_WEEK_PAYOUT = 5_200;
export const SLOW_WEEK_PAYOUT = 3_700;

/**
 * Made-up delivery rider sample (all numbers are dummy).
 * ₹4,800 in hand, ₹1,000 minimum, weekly payouts of ₹5,200 (or `firstWeek`
 * for the slow-week scenario), room rent ₹4,500 on the 5th, bike EMI ₹2,900
 * on the 10th, and ₹420/day for fuel and food.
 */
export function deliverySampleState(
  today: ISODate = SAMPLE_TODAY,
  firstWeek: number = USUAL_WEEK_PAYOUT,
): MoneyState {
  // Paid every Monday. On a Monday, that day's payout is already in the balance.
  const firstPayout = addDays(today, ((8 - weekdayOf(today)) % 7) || 7);
  return {
    today,
    balance: 4_800,
    minimumBalance: 1_000,
    recurring: [
      { id: "rent", name: "Room rent", direction: "out", amount: 4_500, day: 5, flexibility: "fixed" },
      { id: "bike", name: "Bike EMI", direction: "out", amount: 2_900, day: 10, flexibility: "fixed" },
    ],
    habits: [{ id: "fuel-food", name: "Fuel and food", perDay: 420, flexibility: "fixed" }],
    dated: Array.from({ length: 160 }, (_, week) => ({
      id: `week-${week + 1}`,
      name: `Week ${week + 1} payout`,
      direction: "in" as const,
      amount: week === 0 ? firstWeek : USUAL_WEEK_PAYOUT,
      date: addDays(firstPayout, week * 7),
    })),
    reserve: { target: 0, saved: 0 },
    goals: [],
    monthlySaving: 0,
    savingDay: 1,
  };
}
