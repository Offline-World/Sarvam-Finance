import { forecast, isBelowMinimum, lowestPoint, type Day } from "@/lib/money/forecast";
import type { SavingForecast } from "@/lib/money/goals";
import { addMonths, monthlyDates, type ISODate } from "@/lib/money/dates";
import { annualEnd, cashFlowSafety } from "@/lib/money/safety";
import { daysLater, habitsFromEntries, possibleCuts } from "@/lib/money/savings";
import { sampleCategories } from "@/lib/money/sample";
import type { Cut, MoneyState } from "@/lib/money/types";
import { todayInIndia, type AppState, type KeptCut } from "./store";

const DAYS_PER_MONTH = 365 / 12;

/** The stored numbers plus everything the person has logged and added to their plan. */
export function moneyState(app: AppState): MoneyState {
  const state = structuredClone(app.core);
  // Own numbers stay as they were saved until someone changes them, and the days ahead are counted from today.
  if (app.mode === "own" && state.today < todayInIndia()) state.today = todayInIndia();
  if (app.mode === "sample" && app.role === "me") state.habits = habitsFromEntries(app.entries, state.today, sampleCategories);
  for (const cut of app.kept) applyCut(state, cut);
  state.recurring = state.recurring.filter((item) => item.amount >= 1);
  const extra = app.kept.reduce((sum, cut) => sum + cut.savedPerMonth, 0);
  state.monthlySaving = Math.floor(app.core.monthlySaving + extra);
  return state;
}

function applyCut(state: MoneyState, cut: KeptCut) {
  const bill = state.recurring.find((item) => item.id === cut.itemId);
  const habit = state.habits.find((item) => item.id === cut.itemId);
  if (cut.kind === "stop") {
    state.recurring = state.recurring.filter((item) => item !== bill);
  } else if (cut.kind === "reduce") {
    if (bill?.minAmount !== undefined) Object.assign(bill, { amount: bill.minAmount, flexibility: "fixed" });
    if (habit?.minPerDay !== undefined)
      Object.assign(habit, { perDay: Math.min(habit.perDay, habit.minPerDay), flexibility: "fixed" });
  } else {
    if (bill) {
      bill.amount -= cut.savedPerMonth;
      if (bill.minAmount !== undefined) bill.minAmount = Math.min(bill.minAmount, bill.amount);
    }
    if (habit) {
      habit.perDay = Math.max(0, habit.perDay - cut.savedPerMonth / DAYS_PER_MONTH);
      if (habit.minPerDay !== undefined) habit.minPerDay = Math.min(habit.minPerDay, habit.perDay);
    }
  }
}

/** The part of a forecast people see: 12 months from today. */
export function nextYear(state: MoneyState, days: Day[]): Day[] {
  const end = addMonths(state.today, 12);
  return days.filter((day) => day.date <= end);
}

/** The tightest day of each month, this month and the 12 after it. */
export function monthlyLows(state: MoneyState, days: Day[]): Day[] {
  const lows = new Map<string, Day>();
  for (const day of nextYear(state, days)) {
    const month = day.date.slice(0, 7);
    const low = lows.get(month);
    if (!low || day.low < low.low) lows.set(month, day);
  }
  return [...lows.values()];
}

/**
 * The last payment a shop typed in. Own shop numbers hold only the next payment to staff, to a supplier and from a
 * customer, so nothing can be promised after it. Null for every other plan, where bills and pay repeat all year.
 */
export function lastKnownDay({ mode, role }: Pick<AppState, "mode" | "role">, state: MoneyState): ISODate | null {
  if (mode !== "own" || role !== "business") return null;
  return (state.dated ?? []).reduce((last, { date }) => (date > last ? date : last), state.today);
}

/** The largest payment out on a day, from the plan's own items. Today's are already in the balance. */
export function biggestPayment(state: MoneyState, date: ISODate) {
  const monthly = state.recurring.filter(
    ({ day, endsOn }) => !(endsOn && date > endsOn) && monthlyDates(state.today, date, day).at(-1) === date,
  );
  const once = (state.dated ?? []).filter((item) => item.date === date && date > state.today);
  return [...monthly, ...once].filter((item) => item.direction === "out").sort((a, b) => b.amount - a.amount)[0];
}

export function firstUnsafeDay(state: MoneyState, days: Day[]): Day | undefined {
  return days.find((day) => isBelowMinimum(day.low, state.minimumBalance));
}

/** How today's balance is spoken for: what is needed before the lowest day, the minimum, and what is free. */
export function spendingRoom(state: MoneyState) {
  const { safeSpendingToday: free, safeThrough, laterWarning } = cashFlowSafety(state);
  // With nothing free, the amount that is missing has to cover the whole year, or it would look smaller than it is.
  const through = free > 0 ? safeThrough : annualEnd(state.today);
  const lowest = lowestPoint(forecast(state, { through }));
  return {
    balance: state.balance,
    neededUntil: lowest.date,
    // With money to spare, the three parts add up to the balance.
    needed: Math.max(0, free > 0 ? state.balance - state.minimumBalance - free : Math.ceil(state.balance - lowest.low)),
    minimum: state.minimumBalance,
    free,
    laterWarning,
  };
}

/** The fewest and most days sooner that the reserve and goals arrive, or null when none arrives sooner. */
export function goalsSooner(before: SavingForecast, after: SavingForecast): [number, number] | null {
  const days = [
    daysLater(before.reserveFullOn, after.reserveFullOn),
    ...after.goals.map(({ id, reachedOn }) => daysLater(before.goals.find((goal) => goal.id === id)?.reachedOn ?? null, reachedOn)),
  ].flatMap((later) => (later !== null && later < 0 ? [-later] : []));
  return days.length ? [Math.min(...days), Math.max(...days)] : null;
}

export interface SpendingItem {
  id: string;
  name: string;
  perMonth: number;
}

/** Everything money goes out on, with what it costs in a normal month. */
export function spendingItems(state: MoneyState): SpendingItem[] {
  return [
    ...state.habits.map(({ id, name, perDay }) => ({ id, name, perMonth: perDay * DAYS_PER_MONTH })),
    ...state.recurring
      .filter((item) => item.direction === "out")
      .map(({ id, name, amount }) => ({ id, name, perMonth: amount })),
  ].filter((item) => item.perMonth >= 1);
}

export interface IdeaChoice {
  id: string;
  name: string;
  item: SpendingItem;
  /** What it can still save, after the other choices on the same spending. */
  saves: number;
  /** What the person said it would save. */
  asked: number;
  on: boolean;
}

/** Recommendations first, then the person's own ideas. Together they never save more than an item costs. */
export function savingChoices(app: AppState, state: MoneyState, chosen: ReadonlySet<string>) {
  const items = new Map(spendingItems(state).map((item) => [item.id, item]));
  const left = new Map([...items].map(([id, item]) => [id, item.perMonth]));
  const take = (id: string, amount: number) => left.set(id, Math.max(0, (left.get(id) ?? 0) - amount));

  const recommended = possibleCuts(state).sort((a, b) => b.savedPerMonth - a.savedPerMonth);
  const chosenCuts = recommended.filter((cut) => chosen.has(cut.id));
  chosenCuts.forEach((cut) => take(cut.id, cut.savedPerMonth));

  const ideas = app.ideas.flatMap((idea): IdeaChoice[] => {
    const item = items.get(idea.itemId);
    if (!item) return [];
    const saves = Math.min(idea.perMonth, left.get(item.id) ?? 0);
    const on = chosen.has(idea.id) && saves >= 1;
    if (on) take(item.id, saves);
    return [{ id: idea.id, name: idea.name, item, saves, asked: idea.perMonth, on }];
  });

  const kept: KeptCut[] = [
    ...chosenCuts.map((cut: Cut) => ({ ...cut, itemId: cut.id })),
    ...ideas
      .filter((idea) => idea.on)
      .map((idea) => ({
        id: idea.id,
        itemId: idea.item.id,
        name: idea.name,
        kind: "idea" as const,
        savedPerMonth: idea.saves,
      })),
  ];
  return { recommended, ideas, kept, total: kept.reduce((sum, cut) => sum + cut.savedPerMonth, 0) };
}

/** The plan as it would be without the savings the person has added to it. */
export function withoutSavings(app: AppState): MoneyState {
  return moneyState({ ...app, kept: [] });
}

/** Whether a goal that would never have been reached gets a date. */
export function goalsGetDates(before: SavingForecast, after: SavingForecast): boolean {
  return (
    (!before.reserveFullOn && !!after.reserveFullOn) ||
    after.goals.some(({ id, reachedOn }) => reachedOn && !before.goals.find((goal) => goal.id === id)?.reachedOn)
  );
}
