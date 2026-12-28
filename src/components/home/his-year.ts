import { addDays, type ISODate } from "@/lib/money/dates";
import { SAMPLE_TODAY, sampleState } from "@/lib/money/sample";
import type { MoneyState } from "@/lib/money/types";
import { phoneBestDay, yearAfterPhone } from "./board-rows";

/** The year of the made-up salaried man on the front page. Every figure comes from his plan, through the money engine. */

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

/** Always the made-up person, so the picture and its words can't disagree. */
export const HIM = sampleState(SAMPLE_TODAY);
export const YEARS = hisYears(HIM);
export const LAST = YEARS.buys.lows.length - 1;
export const dateOf = (day: number) => addDays(HIM.today, day);

export interface Month {
  /** Its first day, which names it. */
  date: ISODate;
  /** The least money he has on any day of it. */
  low: number;
}

/** The least money in each month. The few days before the first whole month are left out. */
export function monthsOf(lows: number[]): Month[] {
  const months: Month[] = [];
  lows.forEach((low, day) => {
    const date = dateOf(day);
    if (date.endsWith("-01")) months.push({ date, low });
    else if (months.length > 0) months.at(-1)!.low = Math.min(months.at(-1)!.low, low);
  });
  return months;
}
