import { describe, expect, it } from "vitest";
import { planBreak, type BreakPlan } from "./breaks";
import { daysBetween } from "./dates";
import { forecast, isSafe, spareMoney } from "./forecast";
import { forecastSaving } from "./goals";
import { comparePurchase, type OptionKind } from "./purchase";
import { sampleCategories, sampleEntries, sampleState } from "./sample";
import { findCuts, habitsFromEntries, monthlySurplus, possibleCuts, savingIdeas } from "./savings";

const today = "2026-12-25";
const state = sampleState(today);
const sum = (plan: BreakPlan) => plan.taken.reduce((total, item) => total + item.amount, 0);
const names = (plan: BreakPlan) => plan.taken.map((item) => item.goalId ?? item.from);

describe("savings", () => {
  it("averages daily spending and ignores one-off entries", () => {
    const entries = sampleEntries(today);
    const trip = { ...entries[0], id: "trip", amount: 5_000, oneOff: true };
    const habits = habitsFromEntries([...entries, trip], today, sampleCategories);
    expect(habits.map((habit) => habit.perDay)).toEqual([160, 160, 90, 50]);
  });
  it("averages over the days logged when there are fewer than 30", () => {
    const entries = sampleEntries(today).filter((entry) => daysBetween(entry.date, today) < 5);
    expect(habitsFromEntries(entries, today, sampleCategories)[2].perDay).toBe(90);
  });
  it("matches a hand-worked surplus", () => {
    // 65,000 - 32,800 bills - 460 a day x 365 / 12 (13,991.67)
    expect(monthlySurplus(state)).toBe(18_208);
  });
  it("only offers cuts the user marked flexible, and never makes a goal later", () => {
    expect(possibleCuts(state).map((cut) => cut.id).sort()).toEqual(["eating-out", "gym", "shopping", "streaming"]);
    for (const idea of savingIdeas(state)) for (const goal of idea.goals) expect(goal.daysSooner).toBeGreaterThanOrEqual(0);
  });
  it("finds the fewest cuts, and none when they can't help in time", () => {
    const spare = spareMoney(state);
    const cuts = findCuts(state, [{ date: today, amount: spare + 500 }]);
    expect(cuts).toHaveLength(1);
    expect(isSafe(state, forecast(state, { payments: [{ date: today, amount: spare + 500 }], cuts: cuts! }))).toBe(true);
    expect(findCuts(state, [{ date: today, amount: 60_000 }])).toBeNull();
  });
});

describe("breaks", () => {
  it("emergency uses spare money, then the reserve, then goals", () => {
    const plan = planBreak(state, { type: "emergency", amount: 80_000, date: today });
    expect(names(plan)).toEqual(["spare", "reserve", "car", "laptop"].slice(0, plan.taken.length));
    expect(names(plan)).toContain("car");
    expect(sum(plan)).toBe(80_000);
    expect(plan.after.safe).toBe(true);
  });
  it("reports what no source can cover", () => {
    const plan = planBreak(state, { type: "emergency", amount: 5_00_000, date: today });
    expect(plan.uncovered).toBeGreaterThan(0);
    expect(sum(plan) + plan.uncovered).toBe(5_00_000);
  });
  it("urgent leaves the reserve alone until the user agrees", () => {
    const request = { type: "urgent", amount: 70_000, date: today } as const;
    const asked = planBreak(state, request);
    expect(names(asked)).toEqual(["spare", "car", "laptop"]);
    expect(asked.canAlsoUse).toBe("reserve");
    const agreed = planBreak(state, { ...request, allowReserve: true });
    expect(names(agreed)).toEqual(["spare", "car", "laptop", "reserve"]);
    expect(agreed.uncovered).toBe(0);
  });
  it("treat stays within spare money until the user agrees, and never uses the reserve", () => {
    const request = { type: "treat", amount: 20_000, date: today } as const;
    const asked = planBreak(state, request);
    expect(names(asked)).toEqual(["spare"]);
    expect(asked.canAlsoUse).toBe("goals");
    expect(asked.gentler!.amountToday).toBe(spareMoney(state));
    const huge = planBreak(state, { ...request, amount: 5_00_000, allowGoals: true });
    expect(names(huge)).not.toContain("reserve");
  });
  it("shows the delay and the exact monthly amount that undoes it", () => {
    const plan = planBreak(state, { type: "emergency", amount: 40_000, date: today });
    const delays = plan.after.saving.goals.map((goal, i) => daysBetween(plan.before.saving.goals[i].reachedOn!, goal.reachedOn!));
    expect(delays.every((days) => days > 0)).toBe(true);
    const retry = (extra: number) => {
      const saving = forecastSaving(plan.after.state, { monthlySaving: state.monthlySaving + extra });
      return saving.reserveFullOn! <= plan.before.saving.reserveFullOn!
        && saving.goals.every((goal, i) => goal.reachedOn! <= plan.before.saving.goals[i].reachedOn!);
    };
    expect(plan.extraPerMonth).toBeGreaterThan(0);
    expect(retry(plan.extraPerMonth!)).toBe(true);
    expect(retry(plan.extraPerMonth! - 1)).toBe(false);
  });
  it("a treat within spare money moves no goal", () => {
    const plan = planBreak(state, { type: "treat", amount: 5_000, date: today });
    expect(plan.after.saving).toEqual(plan.before.saving);
    expect(plan.extraPerMonth).toBe(0);
  });
  it("rejects an empty amount", () => {
    expect(() => planBreak(state, { type: "treat", amount: 0, date: today })).toThrow("more than zero");
  });
});

describe("purchases", () => {
  const options = comparePurchase(state, {
    price: 60_000, cheaperPrice: 35_000, emi: { months: 18, perMonth: 3_700, payToday: 999 },
  });
  const get = (kind: OptionKind) => options.find((option) => option.kind === kind)!;

  it("puts safe options first, then lower cost", () => {
    const flags = options.map((option) => option.safe);
    expect(flags).toEqual([...flags].sort((a, b) => Number(b) - Number(a)));
    expect(options[0].kind).toBe("cheaper");
  });
  it("keeps the same purchase ranking when an unfunded zero-share goal is added", () => {
    const request = { price: 40_000 };
    const without = comparePurchase(state, request);
    const withZeroShare = comparePurchase({
      ...state, goals: [...state.goals, { id: "trip", name: "Trip", target: 10_000, saved: 0, wantedBy: "2027-06-01", share: 0 }],
    }, request);

    expect(without[0].kind).toBe("wait");
    expect(withZeroShare.map(({ kind }) => kind)).toEqual(without.map(({ kind }) => kind));
  });
  it("won't call an unaffordable payment safe", () => {
    expect(get("payNow").safe).toBe(false);
    expect(get("payNow").lowest.amount).toBeLessThan(state.minimumBalance);
  });
  it("saving up is safe and shows what it costs the goals", () => {
    expect(get("saveUp")).toMatchObject({ safe: true, totalCost: 60_000 });
    expect(get("saveUp").goalDelays.every((goal) => goal.days! > 0)).toBe(true);
  });
  it("counts every EMI, including those past 12 months", () => {
    expect(get("emi").payments).toHaveLength(19);
    expect(get("emi").payments.at(-1)!.date).toBe("2028-06-25");
    expect(get("emi").totalCost).toBe(67_599);
  });
  it("rejects a cheaper price that isn't cheaper", () => {
    expect(() => comparePurchase(state, { price: 100, cheaperPrice: 100 })).toThrow("below the full price");
  });
});
