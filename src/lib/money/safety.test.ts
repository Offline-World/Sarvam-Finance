import { describe, expect, it } from "vitest";
import { planBreak } from "./breaks";
import { addDays } from "./dates";
import { forecast, isSafe, type Day } from "./forecast";
import { comparePurchase } from "./purchase";
import { assessForecasts, cashFlowSafety, paymentWindow, summarizeForecast } from "./safety";
import { sampleState } from "./sample";

const today = "2026-12-26";
const state = sampleState(today);

function days(lows: number[]): Day[] {
  return lows.map((low, index) => ({ date: addDays(today, index), low, balance: low }));
}

describe("shortfall and safety windows", () => {
  it.each([
    [[6000, 6000, 6000], [6000, 6000, 5500], "none", null],
    [[4000, 6000, 6000], [3500, 6000, 5500], "already_there", null],
    [[4000, 6000, 5500], [4000, 6000, 4800], "caused_by_this", "2026-12-28"],
    [[6000, 6000, 4000], [4800, 6000, 4000], "brought_forward", today],
  ])("compares %j and %j and identifies %s", (before, after, cause, firstNewDate) => {
    const check = assessForecasts(state, days(before), days(after), paymentWindow(today, true));
    expect(check.shortfall.cause).toBe(cause);
    expect(check.shortfall.firstNew?.date ?? null).toBe(firstNewDate);
  });

  it("checks through day 90 and treats day 91 as a warning", () => {
    const window = paymentWindow(today, true);
    expect(window).toEqual({ startsOn: today, safeThrough: "2027-03-26", warningThrough: "2027-12-26" });
    const before = days(Array.from({ length: 93 }, () => 6_000));
    const dipOn = (index: number) => before.map((day, position) => position === index ? { ...day, low: 4_800 } : day);
    expect(assessForecasts(state, before, dipOn(90), window)).toMatchObject({ safe: false, laterWarning: null });
    expect(assessForecasts(state, before, dipOn(91), window)).toMatchObject({
      safe: true, laterWarning: { date: "2027-03-27", amount: 4_800 },
    });
    expect(paymentWindow("2027-12-26", true).safeThrough).toBe("2028-03-25");
    expect(paymentWindow("2028-02-29", false).safeThrough).toBe("2029-02-28");
  });

  it("allows floating-point noise at the floor but reports a one-paisa shortfall", () => {
    expect(isSafe(state, days([4_999.99999999]))).toBe(true);
    expect(isSafe(state, days([4_999.99]))).toBe(false);
  });

  it("can see a baseline dip before a safe wait date without attributing it to the purchase", () => {
    const options = comparePurchase({ ...state, balance: 6_000 }, { price: 1_000, allowPause: false });
    const wait = options.find((option) => option.kind === "wait");
    expect(wait).toMatchObject({
      safe: true,
      payments: [{ date: "2027-01-02", amount: 1_000 }],
      existingShortfall: {
        firstBelow: { date: "2026-12-29" },
        lowest: { date: "2027-01-01", amount: 3_240 },
      },
    });
  });

  it("checks a large payment made in month 12 for an entire year after that payment", () => {
    const savings = { ...state, balance: 1_00_000, monthlySaving: 20_000 };
    const date = "2027-12-26";
    const window = paymentWindow(date, false);
    const baseline = forecast(savings, { through: window.warningThrough });
    const scenario = forecast(savings, { through: window.warningThrough, payments: [{ date, amount: 68_000 }] });
    expect(assessForecasts(savings, baseline, scenario, window)).toMatchObject({ safe: false, safeThrough: "2028-12-26" });
    expect(scenario.find((day) => day.date === "2028-03-01")?.low).toBe(4_540);
  });

  it("quotes the same safe-spend limit as the purchase check", () => {
    const higherSaving = { ...state, monthlySaving: 19_000 };
    const cash = cashFlowSafety(higherSaving);
    expect(cash).toMatchObject({
      safeSpendingToday: 9_180,
      laterWarning: { date: "2027-03-31" },
      shortfall: { cause: "caused_by_this" },
    });
    for (const [increment, safe] of [[0, true], [1, false]] as const) {
      const options = comparePurchase(higherSaving, { price: cash.safeSpendingToday + increment, allowPause: false, allowCuts: false });
      expect(options.find((option) => option.kind === "payNow")).toMatchObject({ safe });
    }
  });

  it("keeps the plan for the full price and checks EMI through 90 days after the last payment", () => {
    const options = comparePurchase(state, {
      price: 65_001, cheaperPrice: 1_000, emi: { months: 18, perMonth: 4_000, payToday: 0 },
      allowCuts: false, allowPause: false,
    });
    expect(options.find((option) => option.kind === "cheaper")).toMatchObject({ safeThrough: "2027-12-26" });
    expect(options.find((option) => option.kind === "emi")).toMatchObject({ safeThrough: "2028-09-24" });
    expect(comparePurchase(state, { price: 65_000, allowPause: false, allowCuts: false })
      .find((option) => option.kind === "payNow")).toMatchObject({ safeThrough: "2027-03-26" });
  });

  it("uses saved goal money and respects a maximum total cost", () => {
    const options = comparePurchase(state, { price: 20_000, goalId: "laptop", allowPause: false, maxTotalCost: 20_000 });
    expect(options.find((option) => option.kind === "payNow")).toMatchObject({
      safe: true, totalCost: 20_000, goalMoneyUsed: 12_000, pausedMonths: 0,
      goalDelays: [{ id: "car" }],
    });
    expect(comparePurchase(state, { price: 20_000, maxTotalCost: 19_999 })).toEqual([]);
  });
});

describe("same-day breaks", () => {
  it("leaves cash for the savings transfer restarted by an emergency withdrawal", () => {
    const plan = planBreak({
      ...state, balance: 20_000, minimumBalance: 5_000, habits: [], goals: [],
      recurring: [
        { id: "salary", name: "Salary", direction: "in", amount: 60_000, day: 1, flexibility: "fixed" },
        { id: "rent", name: "Rent", direction: "out", amount: 45_000, day: 2, flexibility: "fixed" },
      ],
      reserve: { target: 50_000, saved: 50_000 }, monthlySaving: 10_000, savingDay: 28,
    }, { type: "emergency", amount: 40_000, date: today });

    expect(plan).toMatchObject({
      taken: [{ from: "spare", amount: 5_000 }, { from: "reserve", amount: 35_000 }],
      uncovered: 0, after: { safe: true }, lowest: { date: "2026-12-28", amount: 5_000 },
    });
  });

  it("reconciles the sample emergency without changing the snapshot", () => {
    const snapshot = structuredClone(state);
    const plan = planBreak(state, { type: "emergency", amount: 1_20_000, date: today });
    expect(plan.taken.map(({ amount }) => amount)).toEqual([10_240, 45_000, 30_000, 12_000]);
    expect(plan.uncovered).toBe(22_760);
    expect(plan.after.safe).toBe(true);
    expect(state).toEqual(snapshot);
  });

  it("does not reuse spare cash in a second break", () => {
    const first = planBreak(state, { type: "treat", amount: 10_000, date: today });
    const second = planBreak(first.after.state, { type: "treat", amount: 10_000, date: today });
    expect(first.after.state.balance).toBe(8_000);
    expect(second.taken).toMatchObject([{ from: "spare", amount: 240 }]);
  });

  it("suggests a catch-up the sample can afford after ₹40,000", () => {
    const { extraPerMonth, extraToRestoreDates } = planBreak(sampleState("2026-12-26"), { type: "emergency", amount: 40_000, date: "2026-12-26" });
    expect(extraPerMonth).toBe(2_823);
    expect(extraToRestoreDates).toBe(2_823);
  });

  it("only recommends affordable catch-up even when the ideal dates require more", () => {
    const plan = planBreak(state, { type: "emergency", amount: 60_000, date: today });
    expect(plan).toMatchObject({ extraPerMonth: 2_940, extraToRestoreDates: 5_000 });
    const withExtra = (extra: number) => forecast({ ...plan.after.state, monthlySaving: state.monthlySaving + extra });
    expect(isSafe(state, withExtra(plan.extraPerMonth!))).toBe(true);
    expect(isSafe(state, withExtra(plan.extraPerMonth! + 1))).toBe(false);
    expect(summarizeForecast(withExtra(plan.extraToRestoreDates!), state.minimumBalance).firstBelow).not.toBeNull();
  });
});
