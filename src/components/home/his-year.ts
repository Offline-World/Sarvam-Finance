import type { TextKey } from "@/i18n";
import { addDays, monthlyDates, type ISODate } from "@/lib/money/dates";
import { forecastSaving } from "@/lib/money/goals";
import { SAMPLE_TODAY, sampleState } from "@/lib/money/sample";
import type { MoneyState } from "@/lib/money/types";
import { PHONE_PRICE, phoneBestDay, yearAfterPhone } from "./board-rows";

/** The year of the made-up salaried man on the front page. Every figure comes from his plan, through the money engine. */

export interface Move {
  name: TextKey;
  /** Negative when money goes out. */
  amount: number;
}

/** What his plan's items are called on the page. */
const NAMES: Record<string, TextKey> = {
  salary: "ownSalary",
  rent: "billRent",
  parents: "trainParents",
  "bike-emi": "trainBike",
  "power-internet": "billPower",
  gym: "trainGym",
  streaming: "trainStreaming",
  phone: "billPhone",
};

/** The money that comes or goes on this day because it is due, in the order of his plan. A quiet day has none. */
export function movesOn(state: MoneyState, date: ISODate, phoneOn: ISODate): Move[] {
  const due = state.recurring
    .filter(({ day, endsOn }) => (!endsOn || date <= endsOn) && monthlyDates(state.today, date, day).at(-1) === date)
    .map(({ id, direction, amount }): Move => {
      const name = NAMES[id];
      if (!name) throw new Error(`"${id}" has no name on the front page`);
      return { name, amount: direction === "in" ? amount : -amount };
    });
  const saved = forecastSaving(state).transfers.find((transfer) => transfer.date === date);
  return [
    ...(date === phoneOn ? [{ name: "trainPhone", amount: -PHONE_PRICE } as const] : []),
    ...due,
    ...(saved ? [{ name: "trainSavings", amount: -saved.amount } as const] : []),
  ];
}

/** What he spends on an ordinary day, on average. */
export const dailySpending = (state: MoneyState) => state.habits.reduce((sum, habit) => sum + habit.perDay, 0);

/** The day with the least money, the first one if there are several. */
export const lowestDay = (lows: number[]) => lows.indexOf(Math.min(...lows));

/** The day he buys it without waiting: the day after his salary, as in his story video. */
export const BUYS_ON: ISODate = "2027-01-02";

/** The two years he can choose between. Each has the day the phone is paid for and the least he has on each of 365 days. */
export function hisYears(state: MoneyState) {
  const year = (phoneOn: ISODate) => {
    const lows = yearAfterPhone(state, phoneOn);
    return { phoneOn, lows, below: lows.filter((low) => low < state.minimumBalance).length };
  };
  return { buys: year(BUYS_ON), waits: year(phoneBestDay(state)) };
}

export type Choice = keyof ReturnType<typeof hisYears>;

/** Always the made-up person, so the picture and its words can't disagree. */
export const HIM = sampleState(SAMPLE_TODAY);
export const YEARS = hisYears(HIM);
export const LAST = YEARS.buys.lows.length - 1;
/** From this day on the two years are the same: he has paid for the phone in both. */
export const SAME_FROM = YEARS.buys.lows.findLastIndex((low, day) => low !== YEARS.waits.lows[day]) + 1;
export const dateOf = (day: number) => addDays(HIM.today, day);
