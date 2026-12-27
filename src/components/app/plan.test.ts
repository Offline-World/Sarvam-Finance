import { expect, it } from "vitest";
import { forecast } from "@/lib/money/forecast";
import { SAMPLE_TODAY, sampleState } from "@/lib/money/sample";
import { moneyState } from "./plan";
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
