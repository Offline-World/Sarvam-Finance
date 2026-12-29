import type { ISODate } from "./dates";
import type { DayCheck } from "./dispatch";
import { compareSlowWeek, type SlowWeekOptions } from "./slow-week";
import type { MoneyState } from "./types";

export interface SlowWeekFacts {
  payoutDate: ISODate;
  usualPayout: number;
  slowPayout: number;
  checkedThrough: ISODate;
  usualTightest: DayCheck;
  slowTightest: DayCheck;
  slowFirstShort: DayCheck | null;
  extraNeeded: number;
}

/** A usual week against a slow one. Null when the plan has no payout on a date. Used by the assistant's tool and by Ask without AI. */
export function slowWeekCheck(state: MoneyState, change?: Pick<SlowWeekOptions, "drop" | "payout">): SlowWeekFacts | null {
  const week = compareSlowWeek(state, change);
  return week && {
    payoutDate: week.payoutDate,
    usualPayout: week.usual.payoutAmount,
    slowPayout: week.slow.payoutAmount,
    checkedThrough: week.through,
    usualTightest: week.usual.tightest,
    slowTightest: week.slow.tightest,
    slowFirstShort: week.slow.firstShort,
    extraNeeded: week.bufferNeeded,
  };
}
