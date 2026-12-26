import { describe, expect, it } from "vitest";
import { sampleState } from "./sample";
import { validateMoneyState } from "./validate";

const sample = () => sampleState("2026-12-26");

describe("validateMoneyState", () => {
  it("accepts the sample without changing it", () => {
    const state = sample();
    expect(() => validateMoneyState(state)).not.toThrow();
    expect(state).toEqual(sample());
  });

  it("accepts a negative cash balance, zero goal shares and an overfunded goal", () => {
    const state = sample();
    state.balance = -500;
    for (const goal of state.goals) goal.share = 0;
    state.goals[0].saved = state.goals[0].target + 1;
    expect(() => validateMoneyState(state)).not.toThrow();
  });

  it.each([0, 32, 1.5])("rejects %s for recurring and saving days", (day) => {
    const state = sample();
    state.recurring[0].day = day;
    expect(() => validateMoneyState(state)).toThrow("recurring[0].day must be a whole number from 1 to 31");
    expect(() => validateMoneyState({ ...sample(), savingDay: day })).toThrow("savingDay must be a whole number from 1 to 31");
  });

  it.each([Infinity, NaN, "500"])("rejects %s as a money amount", (value) => {
    expect(() => validateMoneyState({ ...sample(), monthlySaving: value })).toThrow("monthlySaving must be a finite number");
  });

  it("rejects an impossible calendar date and a minimum above the amount", () => {
    expect(() => validateMoneyState({ ...sample(), today: "2027-02-29" })).toThrow("today must be a real YYYY-MM-DD date");
    const state = sample();
    state.habits[0].minPerDay = state.habits[0].perDay + 1;
    expect(() => validateMoneyState(state)).toThrow("habits[0].minPerDay must be no more than the amount");
  });

  it("blocks duplicate cut IDs across bills and habits", () => {
    const state = sample();
    state.habits[0].id = state.recurring[1].id;
    expect(() => validateMoneyState(state)).toThrow("habits[0].id duplicates recurring[1].id");
  });

  it("checks goal IDs separately from cut IDs", () => {
    const state = sample();
    state.goals[0].id = state.recurring[1].id;
    expect(() => validateMoneyState(state)).not.toThrow();
    state.goals[1].id = state.goals[0].id;
    expect(() => validateMoneyState(state)).toThrow("goals[1].id duplicates goals[0].id");
  });
});
