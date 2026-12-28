import { expect, it } from "vitest";
import { forecast } from "@/lib/money/forecast";
import { forecastSaving } from "@/lib/money/goals";
import { SAMPLE_TODAY, sampleState } from "@/lib/money/sample";
import { biggestPayment, goalsGetDates, goalsSooner, moneyState, savingChoices, withoutSavings } from "./plan";
import { sampleApp } from "./store";

it("counts Delivery's fuel and food every day", () => {
  const state = moneyState(sampleApp("delivery"));
  expect(state.habits).toMatchObject([{ name: "Fuel and food", perDay: 420 }]);
  expect(forecast(state, { through: "2027-01-31" }).at(-1)).toMatchObject({ date: "2027-01-31", balance: 8_280 });
});

it("gives Business no empty spending categories", () => {
  expect(moneyState(sampleApp("business")).habits).toEqual([]);
});

it("leaves the Me sample as it was, worked out from logged expenses", () => {
  const app = sampleApp("me");
  expect(moneyState(app)).toEqual(sampleState(SAMPLE_TODAY));
  expect(moneyState({ ...app, entries: [] }).habits.map(({ perDay }) => perDay)).toEqual([0, 0, 0, 0]);
});

it("names the largest payment out on a day, and nothing when nothing is paid", () => {
  const business = moneyState(sampleApp("business"));
  expect(biggestPayment(business, "2027-01-08")?.name).toBe("Payroll");
  // Money coming in isn't a payment.
  expect(biggestPayment(business, "2027-01-11")).toBeUndefined();
  // Anything dated today is already in the balance.
  expect(biggestPayment({ ...business, today: "2027-01-08" }, "2027-01-08")).toBeUndefined();

  const delivery = moneyState(sampleApp("delivery"));
  expect(biggestPayment(delivery, "2027-01-10")?.name).toBe("Bike EMI");
  expect(biggestPayment(delivery, "2027-01-11")).toBeUndefined();

  const me = moneyState(sampleApp("me"));
  // Rent and money to parents fall on the same day.
  expect(biggestPayment(me, "2027-01-03")?.name).toBe("Rent");
  // The bike loan's last payment is behind it by then.
  expect(biggestPayment(me, "2028-03-05")).toBeUndefined();
});

it("says how much sooner the goals arrive once a saving is added", () => {
  const app = sampleApp("me");
  const state = moneyState(app);
  const { kept, total } = savingChoices(app, state, new Set(["gym"]));
  const before = forecastSaving(state);
  expect(total).toBe(1_500);
  expect(goalsSooner(before, forecastSaving(moneyState({ ...app, kept })))).toEqual([30, 61]);
  expect(goalsSooner(before, before)).toBeNull();
});

it("compares the plan with and without the savings added to it, however long ago that was", () => {
  const app = sampleApp("me");
  const { kept } = savingChoices(app, moneyState(app), new Set(["gym"]));
  const after = { ...app, kept };
  expect(withoutSavings(after)).toEqual(moneyState(app));
  expect(goalsSooner(forecastSaving(withoutSavings(after)), forecastSaving(moneyState(after)))).toEqual([30, 61]);
});

it("says when a saving gives a goal its first date", () => {
  const state = { ...sampleState(SAMPLE_TODAY), monthlySaving: 0 };
  const never = forecastSaving(state);
  expect(goalsGetDates(never, forecastSaving(state, { monthlySaving: 1_500 }))).toBe(true);
  expect(goalsGetDates(never, never)).toBe(false);
  const dated = forecastSaving({ ...state, monthlySaving: 15_000 });
  expect(goalsGetDates(dated, forecastSaving(state, { monthlySaving: 16_500 }))).toBe(false);
});
