import { addDays, daysBetween, type ISODate } from "./dates";
import { forecast, isSafe } from "./forecast";
import { forecastSaving } from "./goals";
import { monthlyDatedPayments, monthlyTakeHome } from "./safety";
import type { Cut, Entry, Flexibility, Habit, MoneyState, Payment } from "./types";

export const DAYS_PER_MONTH = 365 / 12;
const HABIT_WINDOW_DAYS = 30;
const MAX_CUTS = 3;
/** Each combination replays a year or more. All groups of up to 3 from 8 make 92. */
const CUTS_TRIED = 8;

export interface Category {
  id: string;
  name: string;
  flexibility: Flexibility;
  minPerDay?: number;
}

/** Usual daily spending per category, from the last 30 days or since the first entry if later. */
export function habitsFromEntries(entries: Entry[], today: ISODate, categories: Category[]): Habit[] {
  const past = entries.filter((entry) => entry.date <= today);
  const first = past.reduce((earliest, entry) => (entry.date < earliest ? entry.date : earliest), today);
  const windowStart = addDays(today, 1 - HABIT_WINDOW_DAYS);
  const from = first > windowStart ? first : windowStart;
  const days = daysBetween(from, today) + 1;

  return categories.map(({ id, name, flexibility, minPerDay }) => {
    const total = past
      .filter((e) => e.direction === "out" && !e.oneOff && e.category === id && e.date >= from)
      .reduce((sum, e) => sum + e.amount, 0);
    return { id, name, perDay: total / days, flexibility, minPerDay };
  });
}

/** What is left in a normal month after bills, dated payments and daily spending, before saving. Can be negative. */
export function monthlySurplus(state: MoneyState): number {
  const bills = state.recurring
    .filter((item) => item.direction === "out" && (!item.endsOn || item.endsOn > state.today))
    .reduce((sum, item) => sum + item.amount, 0);
  const daily = state.habits.reduce((sum, habit) => sum + habit.perDay, 0) * DAYS_PER_MONTH;
  return Math.floor(monthlyTakeHome(state) - bills - monthlyDatedPayments(state) - daily);
}

/** Every single change the user has said they could make. */
export function possibleCuts(state: MoneyState): Cut[] {
  const bills = state.recurring
    .filter((item) => item.direction === "out" && (!item.endsOn || item.endsOn > state.today))
    .map((item) => ({ ...item, monthly: item.amount, minimum: item.minAmount }));
  const habits = state.habits.map((habit) => ({
    ...habit,
    monthly: habit.perDay * DAYS_PER_MONTH,
    minimum: habit.minPerDay === undefined ? undefined : habit.minPerDay * DAYS_PER_MONTH,
  }));
  return [...bills, ...habits].flatMap(({ id, name, flexibility, monthly, minimum }): Cut[] => {
    if (flexibility === "stoppable" && monthly > 0) return [{ id, name, kind: "stop", savedPerMonth: monthly }];
    if (flexibility === "reducible" && minimum !== undefined && minimum < monthly)
      return [{ id, name, kind: "reduce", savedPerMonth: monthly - minimum }];
    return [];
  });
}

/** Fewest cuts (up to 3), then the smallest, that make these payments safe. Only the largest cuts are tried. Null if none do. */
export function findCuts(
  state: MoneyState,
  payments: Payment[],
  passes = (cuts: Cut[]) => isSafe(state, forecast(state, { payments, cuts })),
): Cut[] | null {
  const pool = possibleCuts(state).sort((a, b) => b.savedPerMonth - a.savedPerMonth).slice(0, CUTS_TRIED);
  const total = (cuts: Cut[]) => cuts.reduce((sum, cut) => sum + cut.savedPerMonth, 0);
  for (let size = 1; size <= MAX_CUTS; size++) {
    const working = combinations(pool, size)
      .filter(passes)
      .sort((a, b) => total(a) - total(b));
    if (working.length > 0) return working[0];
  }
  return null;
}

function combinations<T>(items: T[], size: number): T[][] {
  if (size === 0) return [[]];
  return items.flatMap((item, i) => combinations(items.slice(i + 1), size - 1).map((rest) => [item, ...rest]));
}

export interface SavingIdea {
  cut: Cut;
  /** How many days sooner each goal arrives if the money saved goes to goals. */
  goals: { id: string; name: string; daysSooner: number | null }[];
}

/** Possible cuts, largest first, with their effect on each goal. */
export function savingIdeas(state: MoneyState): SavingIdea[] {
  const before = forecastSaving(state).goals;
  const existingGap = Math.max(0, state.monthlySaving - monthlySurplus(state));
  return possibleCuts(state)
    .sort((a, b) => b.savedPerMonth - a.savedPerMonth)
    .map((cut) => {
      const extra = Math.max(0, Math.floor(cut.savedPerMonth - existingGap));
      const after = forecastSaving(state, { monthlySaving: state.monthlySaving + extra }).goals;
      return {
        cut,
        goals: before.map((goal, i) => ({
          id: goal.id, name: goal.name, daysSooner: daysLater(after[i].reachedOn, goal.reachedOn),
        })),
      };
    });
}

/** Days from one date to another, or null when either is never reached. */
export function daysLater(from: ISODate | null, to: ISODate | null): number | null {
  return from && to ? daysBetween(from, to) : null;
}
