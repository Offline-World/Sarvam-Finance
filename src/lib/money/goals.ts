import { dayInMonth, monthlyDates, type ISODate } from "./dates";
import type { MoneyState, Payment } from "./types";

const MAX_MONTHS = 600;

export interface GoalForecast {
  id: string;
  name: string;
  /** Null when it is never reached at this rate. */
  reachedOn: ISODate | null;
  /** How much is still missing on the date the user wanted it. */
  shortBy: number;
}

export interface SavingForecast {
  reserveFullOn: ISODate | null;
  goals: GoalForecast[];
  /** Money leaving the balance, month by month. */
  transfers: Payment[];
}

/** Whole-rupee split by share. The rounding remainder goes to the first goals, so nothing is lost. */
function split(amount: number, open: { need: number; share: number }[]): number[] {
  const given = open.map(() => 0);
  let left = amount;
  while (left > 0) {
    const active = open.flatMap((goal, i) => (goal.share > 0 && goal.need > given[i] ? [i] : []));
    if (active.length === 0) break;
    const shares = active.reduce((sum, i) => sum + open[i].share, 0);
    if (shares <= 0) break;
    const round = left;
    for (const i of active) {
      const fair = Math.max(1, Math.floor((round * open[i].share) / shares));
      const amountForGoal = Math.min(fair, open[i].need - given[i], left);
      given[i] += amountForGoal;
      left -= amountForGoal;
    }
  }
  return given;
}

/**
 * What still has to leave the balance each month for the whole amount to be saved.
 * `forecastSaving` stops moving money once the reserve and goals are full, or when there are none.
 */
export function savingWithoutGoal(state: MoneyState, through: ISODate): Payment[] {
  const moved = new Map(forecastSaving(state).transfers.map(({ date, amount }) => [date, amount]));
  return monthlyDates(state.today, through, state.savingDay)
    .map((date) => ({ date, amount: state.monthlySaving - (moved.get(date) ?? 0) }))
    .filter(({ amount }) => amount > 0);
}

/** What the reserve and goals hold once the monthly saving up to a day has gone in, in the same order as `forecastSaving`. */
export function afterSaving({ today, reserve, goals, monthlySaving, savingDay }: MoneyState, through: ISODate): Pick<MoneyState, "reserve" | "goals"> {
  const need = ({ target, saved }: { target: number; saved: number }) => Math.max(0, Math.ceil(target - saved));
  return monthlyDates(today, through, savingDay).reduce((held) => {
    const toReserve = Math.min(monthlySaving, need(held.reserve));
    const amounts = split(Math.floor(monthlySaving - toReserve), held.goals.map((goal) => ({ need: need(goal), share: goal.share })));
    return {
      reserve: { ...held.reserve, saved: held.reserve.saved + toReserve },
      goals: held.goals.map((goal, i) => ({ ...goal, saved: goal.saved + amounts[i] })),
    };
  }, { reserve, goals });
}

/** Fill the reserve first, then share monthly savings between goals until each is reached. */
export function forecastSaving(
  state: MoneyState,
  { monthlySaving = state.monthlySaving, pausedMonths = 0 } = {},
): SavingForecast {
  let reserveNeed = Math.max(0, Math.ceil(state.reserve.target - state.reserve.saved));
  let reserveFullOn: ISODate | null = reserveNeed === 0 ? state.today : null;
  const goals = state.goals.map((goal) => {
    const need = Math.max(0, Math.ceil(goal.target - goal.saved));
    return { goal, need, share: goal.share, reachedOn: need === 0 ? state.today : null, shortBy: need };
  });
  const transfers: Payment[] = [];

  const [firstDate] = monthlyDates(state.today, dayInMonth(state.today, 2, 1), state.savingDay);
  for (let month = pausedMonths; month < MAX_MONTHS && monthlySaving > 0; month++) {
    const date = dayInMonth(firstDate, month, state.savingDay);
    const toReserve = Math.min(monthlySaving, reserveNeed);
    reserveNeed -= toReserve;
    if (reserveNeed === 0) reserveFullOn ??= date;

    const amounts = split(Math.floor(monthlySaving - toReserve), goals);
    goals.forEach((item, i) => {
      item.need -= amounts[i];
      if (item.need === 0) item.reachedOn ??= date;
      if (date <= item.goal.wantedBy) item.shortBy = item.need;
    });

    const moved = toReserve + amounts.reduce((sum, amount) => sum + amount, 0);
    if (moved === 0) break;
    transfers.push({ date, amount: moved });
  }

  return {
    reserveFullOn,
    goals: goals.map(({ goal, reachedOn, shortBy }) => ({ id: goal.id, name: goal.name, reachedOn, shortBy })),
    transfers,
  };
}
