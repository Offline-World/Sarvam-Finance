import { expect, it } from "vitest";
import { addDays, daysBetween } from "@/lib/money/dates";
import { comparePurchase } from "@/lib/money/purchase";
import { SAMPLE_TODAY, sampleState } from "@/lib/money/sample";
import { bestDay, YEAR_DAYS, yearAfter } from "./year";

const state = sampleState(SAMPLE_TODAY);

it("shows the days that go below the minimum when the phone is bought today", () => {
  const year = yearAfter(state, 40_000, 0);
  expect(year.gaps).toHaveLength(YEAR_DAYS);
  expect(year.daysUnder).toBe(188);
  expect(year.gaps.filter((gap) => gap < 0)).toHaveLength(188);
  expect(year.paused).toBe(0);
});

it("says when an earlier day only works by pausing goal savings", () => {
  const index = daysBetween(state.today, "2027-02-02");
  expect(yearAfter(state, 40_000, index)).toMatchObject({ daysUnder: 0, paused: 2 });
  expect(yearAfter(state, 40_000, index - 1).daysUnder).toBeGreaterThan(0);
});

it("ends on the same day the full answer recommends, with nothing paused", () => {
  const date = bestDay(state, 40_000)!;
  const [recommended] = comparePurchase(state, { price: 40_000, emi: { months: 12, perMonth: 3_700, payToday: 0 } });
  expect(date).toBe("2027-10-02");
  expect(date).toBe(recommended.payments[0].date);
  expect(yearAfter(state, 40_000, daysBetween(state.today, date))).toMatchObject({ daysUnder: 0, paused: 0 });
});

/** Around every day the answer changes, and the last day of the slider. */
it.each([1, 37, 38, 126, 279, 280, YEAR_DAYS - 1])("agrees with Ask when day %i is picked", (index) => {
  const payOn = addDays(state.today, index);
  const option = comparePurchase(state, { price: 40_000, payOn, allowCuts: false }).find(({ payments }) => payments[0].date === payOn)!;
  const year = yearAfter(state, 40_000, index);
  expect({ safe: option.safe, paused: option.pausedMonths }).toEqual({ safe: year.daysUnder === 0, paused: year.paused });
});
