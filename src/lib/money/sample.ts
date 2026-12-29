import { addDays, addMonths, dayInMonth, type ISODate } from "./dates";
import { habitsFromEntries, type Category } from "./savings";
import type { Entry, MoneyState } from "./types";

/** The day the samples were written for. The story on the front page and the film stay on it. In the app, `sampleStateOn` moves them to the real day. */
export const SAMPLE_TODAY: ISODate = "2026-12-26";

/** Made-up salaried engineer in Hyderabad on Rs 65,000 a month take-home. */
export const sampleCategories: Category[] = [
  { id: "groceries", name: "Groceries", flexibility: "fixed" },
  { id: "eating-out", name: "Eating out", flexibility: "reducible", minPerDay: 70 },
  { id: "transport", name: "Transport", flexibility: "fixed" },
  { id: "shopping", name: "Shopping", flexibility: "reducible", minPerDay: 20 },
];

/** Thirty days of spending on a fixed pattern, so the demo looks the same every time. */
export function sampleEntries(today: ISODate): Entry[] {
  return Array.from({ length: 30 }, (_, i) => {
    const date = addDays(today, -i);
    const day: [string, number][] = [["transport", 90]];
    if (i % 3 === 0) day.push(["groceries", 480]);
    if (i % 2 === 0) day.push(["eating-out", 320]);
    if (i % 10 === 5) day.push(["shopping", 500]);
    return day.map(([category, amount]): Entry => ({
      id: `sample-${date}-${category}`, date, direction: "out", category, amount,
    }));
  }).flat();
}

export function sampleState(today: ISODate): MoneyState {
  return {
    today,
    balance: 18_000,
    minimumBalance: 5_000,
    recurring: [
      { id: "salary", name: "Salary", direction: "in", amount: 65_000, day: 1, flexibility: "fixed" },
      { id: "rent", name: "Rent", direction: "out", amount: 16_000, day: 3, flexibility: "fixed" },
      { id: "parents", name: "Money to parents", direction: "out", amount: 8_000, day: 3, flexibility: "fixed" },
      { id: "bike-emi", name: "Bike EMI", direction: "out", amount: 4_200, day: 5, flexibility: "fixed", endsOn: addMonths(today, 14) },
      { id: "power-internet", name: "Electricity and internet", direction: "out", amount: 2_000, day: 8, flexibility: "fixed" },
      { id: "gym", name: "Gym", direction: "out", amount: 1_500, day: 10, flexibility: "stoppable" },
      { id: "streaming", name: "Streaming apps", direction: "out", amount: 700, day: 12, flexibility: "stoppable" },
      { id: "phone", name: "Phone plan", direction: "out", amount: 400, day: 15, flexibility: "fixed" },
    ],
    habits: habitsFromEntries(sampleEntries(today), today, sampleCategories),
    reserve: { target: 1_40_000, saved: 45_000 },
    goals: [
      { id: "laptop", name: "New laptop", target: 80_000, saved: 12_000, wantedBy: dayInMonth(today, 12, 31), share: 40 },
      { id: "car", name: "Car down payment", target: 2_00_000, saved: 30_000, wantedBy: dayInMonth(today, 27, 31), share: 60 },
    ],
    monthlySaving: 15_000,
    savingDay: 2,
  };
}
