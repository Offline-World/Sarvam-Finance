import { addDays, addMonths, dayInMonth, monthlyDates, type ISODate } from "./dates";
import { forecast, HORIZON_MONTHS, isBelowMinimum, lowestPoint, type Day } from "./forecast";
import { forecastSaving, savingWithoutGoal } from "./goals";
import { cashFlowSafety, monthlyDatedPayments, monthlyTakeHome, summarizeForecast, type BalancePoint } from "./safety";
import { DAYS_PER_MONTH, daysLater, monthlySurplus } from "./savings";
import type { MoneyState, Payment, Recurring } from "./types";

const active = (state: MoneyState, direction: Recurring["direction"]) =>
  state.recurring.filter((item) => item.direction === direction && (!item.endsOn || item.endsOn > state.today));
const total = (items: { amount: number }[]) => items.reduce((sum, { amount }) => sum + amount, 0);
const perMonth = (perDay: number) => Math.round(perDay * DAYS_PER_MONTH);

/** Everything the person has entered, with monthly totals that add up. */
export function moneyOverview(state: MoneyState) {
  const bills = active(state, "out");
  const leftBeforeSaving = monthlySurplus(state);
  const income = monthlyTakeHome(state);
  const spending = income - leftBeforeSaving;
  const datedPayments = monthlyDatedPayments(state);
  return {
    today: state.today,
    balance: state.balance,
    minimumBalance: state.minimumBalance,
    safeToSpendToday: income ? cashFlowSafety(state).safeSpendingToday : null,
    income: active(state, "in").map(({ id, name, amount, day }) => ({ id, name, perMonth: amount, dayOfMonth: day })),
    bills: bills
      .toSorted((a, b) => b.amount - a.amount)
      .map(({ id, name, amount, day, flexibility, endsOn }) => ({ id, name, perMonth: amount, dayOfMonth: day, canChange: flexibility !== "fixed", endsOn: endsOn ?? null })),
    datedPayments: (state.dated ?? [])
      .toSorted((a, b) => a.date.localeCompare(b.date))
      .map(({ id, name, direction, amount, date, held }) => ({ id, name, direction, amount, date, held: Boolean(held) })),
    dailySpending: state.habits
      .toSorted((a, b) => b.perDay - a.perDay)
      .map(({ id, name, perDay, flexibility }) => ({ id, name, perMonth: perMonth(perDay), canChange: flexibility !== "fixed" })),
    monthlyTotals: {
      income,
      bills: total(bills),
      datedPayments,
      dailySpending: spending - total(bills) - datedPayments,
      leftBeforeSaving,
      movedToSavings: state.monthlySaving,
      leftAfterSaving: leftBeforeSaving - state.monthlySaving,
    },
    nextMonth: nextMonth(state),
    savingDayOfMonth: state.savingDay,
    emergencyReserve: { ...state.reserve, monthsOfSpendingCovered: spending > 0 ? Math.round((state.reserve.saved / spending) * 10) / 10 : null },
    goals: state.goals.map(({ id, name, target, saved, wantedBy }) => ({ id, name, target, saved, stillNeeded: Math.max(0, target - saved), wantedBy })),
  };
}

/** What the balance gains or loses in the next calendar month, the same as Today's calendar. A month of 31 days costs more than the average one. */
function nextMonth(state: MoneyState) {
  const first = dayInMonth(state.today, 1, 1);
  const end = addDays(dayInMonth(state.today, 2, 1), -1);
  const days = forecast(state, { through: end });
  const before = days.find(({ date }) => date === addDays(first, -1))?.balance ?? state.balance;
  return { month: first.slice(0, 7), leftAfterSaving: Math.round(days.at(-1)!.balance - before) };
}

/** The balance on one day, and everything that moves it between today and then. The tightest day when no date is given. */
export function explainBalance(state: MoneyState, date?: ISODate) {
  const days = forecast(state, date ? { through: date } : {});
  const day = date ? days.at(-1)! : lowestPoint(days);
  const between = (direction: Recurring["direction"]) => state.recurring
    .filter((item) => item.direction === direction)
    .map(({ name, amount, day: dayOfMonth, endsOn }) => {
      const times = monthlyDates(state.today, endsOn && endsOn < day.date ? endsOn : day.date, dayOfMonth).length;
      return { name, dayOfMonth, times, amount: times * amount };
    })
    .filter(({ times }) => times > 0);
  const moneyIn = between("in");
  const bills = between("out");
  const datedInWindow = (state.dated ?? []).filter((item) => item.date > state.today && item.date <= day.date);
  const datedIn = datedInWindow
    .filter((item) => item.direction === "in" && !item.held)
    .map(({ name, date: dueDate, amount }) => ({ name, date: dueDate, amount }));
  const datedOut = datedInWindow
    .filter((item) => item.direction === "out")
    .map(({ name, date: dueDate, amount }) => ({ name, date: dueDate, amount }));
  const heldIncome = datedInWindow
    .filter((item) => item.direction === "in" && item.held)
    .map(({ name, date: dueDate, amount }) => ({ name, date: dueDate, amount }));
  const movedToSavings = total(forecastSaving(state).transfers.filter((transfer) => transfer.date <= day.date));
  const endOfDay = Math.round(day.balance);
  const lowest = Math.round(day.low);
  return {
    date: day.date,
    isTightestDayOfNext12Months: date === undefined,
    startingBalanceToday: state.balance,
    moneyIn,
    bills,
    datedIn,
    datedOut,
    heldIncome,
    // What is left over after the named amounts, so the lines always add up to the balance shown.
    dailySpending: state.balance + total(moneyIn) + total(datedIn) - total(bills) - total(datedOut) - movedToSavings - endOfDay,
    movedToSavings,
    lowestThatDayBeforeIncome: lowest,
    balanceAtEndOfDay: endOfDay,
    minimumBalance: state.minimumBalance,
    belowMinimumBy: isBelowMinimum(day.low, state.minimumBalance) ? state.minimumBalance - lowest : 0,
  };
}

/** The day in a month ("YYYY-MM") when the balance is lowest. */
export function tightestDayIn(state: MoneyState, month: string): ISODate {
  const days = forecast(state, { through: dayInMonth(`${month}-01`, 0, 31) }).filter((day) => day.date.startsWith(month));
  return lowestPoint(days).date;
}

export interface Change {
  /** What is in the bank today, when they ask about another amount than their own. */
  balanceToday?: number;
  /** New monthly amounts for income, bills or daily spending that already exist. 0 stops one. */
  amounts?: { id: string; perMonth: number }[];
  newBill?: { amount: number; dayOfMonth: number };
  /** One amount received or paid once. */
  oneOff?: { direction: "in" | "out"; amount: number; date: ISODate };
  /** Money moved out of the balance into one goal or the reserve: today, or on the day a one-off amount comes in. */
  moveToGoal?: { goalId: string; amount: number };
  monthlySaving?: number;
  /** Months from now with no income at all. */
  monthsWithoutIncome?: number;
}

/** IDs in a change that aren't in the person's plan. */
export function unknownIds(state: MoneyState, { amounts = [], moveToGoal }: Change): string[] {
  const spending = new Set([...state.recurring, ...state.habits].map(({ id }) => id));
  const goals = new Set(["reserve", ...state.goals.map(({ id }) => id)]);
  return [...amounts.map(({ id }) => id).filter((id) => !spending.has(id)), ...(moveToGoal && !goals.has(moveToGoal.goalId) ? [moveToGoal.goalId] : [])];
}

function changed(state: MoneyState, change: Change): MoneyState {
  const amounts = new Map(change.amounts?.map(({ id, perMonth }) => [id, perMonth]));
  const { newBill, moveToGoal: move } = change;
  const addTo = <T extends { saved: number }>(item: T, id: string) => (move?.goalId === id ? { ...item, saved: item.saved + move.amount } : item);
  return {
    ...state,
    balance: change.balanceToday ?? state.balance,
    monthlySaving: change.monthlySaving ?? state.monthlySaving,
    recurring: [
      ...state.recurring.map((item) => ({ ...item, amount: amounts.get(item.id) ?? item.amount })),
      ...(newBill ? [{ id: "new-bill", name: "New bill", direction: "out" as const, amount: newBill.amount, day: newBill.dayOfMonth, flexibility: "fixed" as const }] : []),
    ],
    habits: state.habits.map((habit) => {
      const monthly = amounts.get(habit.id);
      return monthly === undefined ? habit : { ...habit, perDay: monthly / DAYS_PER_MONTH };
    }),
    reserve: addTo(state.reserve, "reserve"),
    goals: state.goals.map((goal) => addTo(goal, goal.id)),
  };
}

/** A bonus can only be moved to a goal once it has arrived. */
const movesOn = (state: MoneyState, { oneOff, moveToGoal }: Change): ISODate =>
  moveToGoal && oneOff?.direction === "in" ? oneOff.date : state.today;

const point = (value: BalancePoint | null) => value && { date: value.date, amount: Math.round(value.amount) };

function outlook(state: MoneyState, days: Day[]) {
  const { firstBelow, lowest } = summarizeForecast(days, state.minimumBalance);
  const leftBeforeSaving = monthlySurplus(state);
  return {
    leftEachMonthBeforeSaving: leftBeforeSaving,
    leftEachMonthAfterSaving: leftBeforeSaving - state.monthlySaving,
    tightestDay: point(lowest),
    firstDayBelowMinimum: point(firstBelow),
    staysAboveMinimum: firstBelow === null,
  };
}

/** Every day of the next 12 months after a change. `plan` is the changed plan, when it isn't the change alone. */
export function daysAfter(state: MoneyState, change: Change, plan = changed(state, change)): Day[] {
  const { oneOff } = change;
  // Money received is a payment below zero.
  const payments: Payment[] = oneOff ? [{ date: oneOff.date, amount: oneOff.direction === "in" ? -oneOff.amount : oneOff.amount }] : [];
  if (change.moveToGoal) payments.push({ date: movesOn(state, change), amount: change.moveToGoal.amount });
  // A new monthly amount leaves the balance even if no goal is left to take it.
  const extra = plan.monthlySaving === state.monthlySaving ? [] : savingWithoutGoal(plan, addMonths(state.today, HORIZON_MONTHS));
  return forecast(plan, { payments: [...payments, ...extra], monthsWithoutIncome: change.monthsWithoutIncome });
}

/** The next 12 months and the goal dates, as planned and after a change. */
export function whatIf(state: MoneyState, change: Change) {
  const next = changed(state, change);
  const movedOn = movesOn(state, change);
  const play = (plan: MoneyState) => outlook(plan, daysAfter(state, change, plan));
  const planned = forecastSaving(state);
  const goalDates = (plan: MoneyState) => {
    const saving = forecastSaving(plan);
    // A goal the moved money fills isn't reached before that money arrives.
    const moved = (id: string, from: ISODate | null, reached: ISODate | null) => {
      const to = id === change.moveToGoal?.goalId && reached && reached < movedOn && !(from && from < movedOn) ? movedOn : reached;
      return { plannedDate: from, newDate: to, daysSooner: daysLater(to, from) };
    };
    return {
      emergencyReserve: { ...plan.reserve, ...moved("reserve", planned.reserveFullOn, saving.reserveFullOn) },
      goals: saving.goals.map((goal, i) => ({ id: goal.id, name: goal.name, ...moved(goal.id, planned.goals[i].reachedOn, goal.reachedOn), wantedBy: state.goals[i].wantedBy, missingOnWantedDate: goal.shortBy })),
    };
  };

  const before = outlook(state, forecast(state));
  const after = play(next);
  // As in savingIdeas: money that only fills an existing monthly gap can't also be saved.
  const freed = Math.min(after.leftEachMonthBeforeSaving - before.leftEachMonthBeforeSaving, after.leftEachMonthAfterSaving);
  const saver = { ...next, monthlySaving: next.monthlySaving + freed };
  return {
    before,
    after,
    changePerMonth: after.leftEachMonthBeforeSaving - before.leftEachMonthBeforeSaving,
    goalDatesIfSavingsStayTheSame: goalDates(next),
    ifTheExtraMoneyIsAlsoSaved: change.monthlySaving === undefined && freed > 0
      ? { extraSavedPerMonth: freed, newMonthlySaving: saver.monthlySaving, staysAboveMinimum: play(saver).staysAboveMinimum, ...goalDates(saver) }
      : null,
  };
}
