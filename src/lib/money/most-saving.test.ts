import { expect, it } from "vitest";
import { addMonths } from "./dates";
import { forecast, isSafe } from "./forecast";
import { mostSaving } from "./most-saving";
import { SAMPLE_TODAY, sampleState } from "./sample";
import type { MoneyState } from "./types";

const state = sampleState(SAMPLE_TODAY);
const staysSafe = (monthlySaving: number, from: MoneyState = state) => {
  const tried = { ...from, monthlySaving };
  return isSafe(tried, forecast(tried, { through: addMonths(from.today, 24) }));
};

it("saves all that is left each month when every day stays safe", () => {
  // 18,208 is left after bills and daily spending.
  expect(mostSaving(state)).toBe(18_200);
  expect(staysSafe(18_200)).toBe(true);
});

it("saves less than what is left when one day would go below the minimum", () => {
  const tight = { ...state, minimumBalance: 15_000 };
  const most = mostSaving(tight);
  expect(most).toBeLessThan(18_200);
  expect(staysSafe(most, tight)).toBe(true);
  expect(staysSafe(most + 100, tight)).toBe(false);
});

it("is nothing when bills take everything, or the balance is already too low", () => {
  expect(mostSaving({ ...state, recurring: state.recurring.filter((item) => item.direction === "out") })).toBe(0);
  expect(mostSaving({ ...state, balance: 1_000 })).toBe(0);
});

it("doesn't depend on what is saved now", () => {
  expect(mostSaving({ ...state, monthlySaving: 0 })).toBe(18_200);
});
