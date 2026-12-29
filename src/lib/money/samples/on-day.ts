import { addDays, addMonths, dayInMonth, daysBetween, type ISODate } from "../dates";
import { forecast } from "../forecast";
import { afterSaving } from "../goals";
import type { ShownRole } from "../roles";
import { SAMPLE_TODAY, sampleState } from "../sample";
import type { MoneyState } from "../types";
import { weekdayOf } from "../weekdays";
import { businessSampleState } from "./business";
import { deliverySampleState } from "./delivery";

/** The same plan on a later day, if everything went as it was forecast. */
export function playForward(state: MoneyState, to: ISODate): MoneyState {
  if (to <= state.today) return state;
  return {
    ...state,
    ...afterSaving(state, to),
    today: to,
    balance: Math.round(forecast(state, { through: to }).at(-1)!.balance),
    ...(state.dated && { dated: state.dated.filter(({ date }) => date > to) }),
  };
}

/** The latest day, up to this one, that has the date of the month the samples were written for. */
function monthStart(today: ISODate): ISODate {
  const day = Number(SAMPLE_TODAY.slice(8));
  const start = dayInMonth(today, 0, day);
  return start <= today ? start : dayInMonth(addMonths(dayInMonth(today, 0, 1), -1), 0, day);
}

/**
 * The rider is paid every Monday, so his month starts on a Saturday, as it does in the sample. The first one from the 24th on is
 * the latest that never leaves him below his minimum in a usual week, however the month falls.
 */
function riderStart(today: ISODate): ISODate {
  const saturday = (first: ISODate) => {
    const from = dayInMonth(first, 0, 24);
    return addDays(from, 6 - weekdayOf(from));
  };
  const month = dayInMonth(today, 0, 1);
  // From a short February, it can be early in March.
  return [0, -1, -2].map((months) => saturday(addMonths(month, months))).find((start) => start <= today)!;
}

/** Whole weeks since the samples were written, so a payment due on a Friday stays on a Friday. */
export const weeksOn = (today: ISODate): number => Math.floor(daysBetween(SAMPLE_TODAY, today) / 7) * 7;

/**
 * A made-up person's plan as it stands on a day, so the app can open on the real date.
 * A month at most is played forward from the sample, so nobody's story runs out. The shop's payments are always one to two weeks away.
 */
export function sampleStateOn(role: ShownRole, today: ISODate): MoneyState {
  if (role === "me") return playForward(sampleState(monthStart(today)), today);
  if (role === "delivery") return playForward(deliverySampleState(riderStart(today)), today);
  const shop = businessSampleState(today);
  return { ...shop, dated: shop.dated!.map((item) => ({ ...item, date: addDays(item.date, weeksOn(today)) })) };
}
