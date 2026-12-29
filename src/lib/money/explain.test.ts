import { describe, expect, it } from "vitest";
import { calendarMonth } from "@/components/app/calendar-month";
import { sampleApp } from "@/components/app/store";
import { explainBalance, moneyOverview, tightestDayIn, unknownIds, whatIf } from "./explain";
import { SAMPLE_TODAY, sampleState } from "./sample";
import { BUSINESS_PAYROLL_DATE, businessSampleState, deliverySampleState } from "./samples";
import type { MoneyState } from "./types";

const sample = sampleState(SAMPLE_TODAY);
const simple: MoneyState = {
  today: "2026-12-25", balance: 10_000, minimumBalance: 2_000,
  recurring: [
    { id: "pay", name: "Salary", direction: "in", amount: 50_000, day: 1, flexibility: "fixed" },
    { id: "rent", name: "Rent", direction: "out", amount: 20_000, day: 5, flexibility: "fixed" },
  ],
  habits: [], reserve: { target: 0, saved: 0 }, goals: [{ id: "trip", name: "Trip", target: 40_000, saved: 0, wantedBy: "2027-12-31", share: 1 }],
  monthlySaving: 10_000, savingDay: 2,
};

describe("overview", () => {
  it("lists what was entered, largest first, with totals that add up", () => {
    const { bills, income, monthlyTotals: sum } = moneyOverview(sample);
    expect(income).toEqual([{ id: "salary", name: "Salary", perMonth: 65_000, dayOfMonth: 1 }]);
    expect(bills[0]).toMatchObject({ name: "Rent", perMonth: 16_000, dayOfMonth: 3 });
    expect(sum).toMatchObject({ income: 65_000, bills: 32_800, leftBeforeSaving: 18_208, leftAfterSaving: 3_208 });
    expect(sum.income - sum.bills - sum.dailySpending).toBe(sum.leftBeforeSaving);
  });

  it("averages the rider's upcoming payouts and leaves held income out", () => {
    const rider = deliverySampleState(SAMPLE_TODAY);
    rider.dated!.push({ id: "held", name: "Held payout", direction: "in", amount: 12_000, date: "2027-01-03", held: true });

    expect(moneyOverview(rider)).toMatchObject({
      safeToSpendToday: 80,
      monthlyTotals: { income: 22_533, bills: 7_400, dailySpending: 12_775, leftBeforeSaving: 2_358 },
    });
  });
});

describe("balance on a date", () => {
  it("matches a hand-worked month and names what moved it", () => {
    // 10,000 + 50,000 pay - 10,000 saved - 20,000 rent
    expect(explainBalance(simple, "2027-01-05")).toMatchObject({
      balanceAtEndOfDay: 30_000, movedToSavings: 10_000, dailySpending: 0, belowMinimumBy: 0,
      moneyIn: [{ name: "Salary", times: 1, amount: 50_000 }], bills: [{ name: "Rent", times: 1, amount: 20_000 }],
    });
  });
  it("adds up on any date, and finds the tightest day by itself", () => {
    for (const date of [undefined, "2027-01-01", "2027-03-15", "2028-04-30"]) {
      const { startingBalanceToday, moneyIn, bills, dailySpending, movedToSavings, balanceAtEndOfDay } = explainBalance(sample, date);
      const sum = (rows: { amount: number }[]) => rows.reduce((all, { amount }) => all + amount, 0);
      expect(startingBalanceToday + sum(moneyIn) - sum(bills) - dailySpending - movedToSavings).toBe(balanceAtEndOfDay);
    }
    expect(explainBalance(sample)).toMatchObject({ date: "2027-01-01", isTightestDayOfNext12Months: true, lowestThatDayBeforeIncome: 15_240 });
  });
});

it("finds the tightest day of one month", () => {
  expect(tightestDayIn(simple, "2027-01")).toBe("2027-01-01");
  expect(tightestDayIn(simple, "2026-12")).toBe("2026-12-25");
});

describe("what if", () => {
  it("shows a rent rise without moving goals that are still paid for", () => {
    const { before, after, changePerMonth, goalDatesIfSavingsStayTheSame, ifTheExtraMoneyIsAlsoSaved } = whatIf(sample, { amounts: [{ id: "rent", perMonth: 19_000 }] });
    expect(changePerMonth).toBe(-3_000);
    expect([before.leftEachMonthAfterSaving, after.leftEachMonthAfterSaving]).toEqual([3_208, 208]);
    expect(goalDatesIfSavingsStayTheSame.goals[0].daysSooner).toBe(0);
    expect(ifTheExtraMoneyIsAlsoSaved).toBeNull();
  });
  it("says how much of the reserve is saved, so a date that doesn't move isn't taken as funded", () => {
    const { goalDatesIfSavingsStayTheSame } = whatIf(sample, { amounts: [{ id: "gym", perMonth: 0 }] });
    expect(goalDatesIfSavingsStayTheSame.emergencyReserve).toMatchObject({ saved: 45_000, target: 140_000, daysSooner: 0 });
    const topped = whatIf(sample, { moveToGoal: { goalId: "reserve", amount: 5_000 } });
    expect(topped.goalDatesIfSavingsStayTheSame.emergencyReserve).toMatchObject({ saved: 50_000, target: 140_000 });
  });
  it("brings a goal forward when freed money is saved, or a bonus goes into it", () => {
    const halved = whatIf(simple, { amounts: [{ id: "rent", perMonth: 10_000 }] });
    expect(halved.ifTheExtraMoneyIsAlsoSaved).toMatchObject({ extraSavedPerMonth: 10_000, goals: [{ plannedDate: "2027-04-02", newDate: "2027-02-02" }] });
    const bonus = whatIf(simple, { oneOff: { direction: "in", amount: 30_000, date: simple.today }, moveToGoal: { goalId: "trip", amount: 30_000 } });
    expect(bonus.goalDatesIfSavingsStayTheSame.goals[0]).toMatchObject({ newDate: "2027-01-02", daysSooner: 90 });
    expect(bonus.after.tightestDay).toEqual({ date: "2026-12-25", amount: 10_000 });
  });
  it("doesn't save money that only fills a monthly gap", () => {
    const gap = { ...simple, monthlySaving: 32_000 };
    expect(whatIf(gap, { amounts: [{ id: "rent", perMonth: 19_000 }] }).ifTheExtraMoneyIsAlsoSaved).toBeNull();
    expect(whatIf(gap, { amounts: [{ id: "rent", perMonth: 15_000 }] }).ifTheExtraMoneyIsAlsoSaved?.extraSavedPerMonth).toBe(3_000);
  });
  it("shows when money runs out without income", () => {
    const { before, after } = whatIf(simple, { monthsWithoutIncome: 3 });
    expect(before.staysAboveMinimum).toBe(true);
    // 10,000 - 10,000 saved on 2 January
    expect(after.firstDayBelowMinimum).toEqual({ date: "2027-01-02", amount: 0 });
  });
  it("adds a new bill and names IDs that don't exist", () => {
    expect(whatIf(simple, { newBill: { amount: 5_000, dayOfMonth: 1 } }).changePerMonth).toBe(-5_000);
    expect(unknownIds(simple, { amounts: [{ id: "rent", perMonth: 1 }, { id: "netflix", perMonth: 0 }], moveToGoal: { goalId: "reserve", amount: 1 } })).toEqual(["netflix"]);
  });
});

describe("dated payments in overview and explainBalance", () => {
  it("explains a Friday payroll with supplier advance and held income accurately", () => {
    const shop = businessSampleState(SAMPLE_TODAY);
    const overview = moneyOverview(shop);
    expect(overview.datedPayments.map(({ id, held }) => ({ id, held }))).toEqual([
      { id: "advance", held: false },
      { id: "payroll", held: false },
      { id: "order-204", held: true },
    ]);

    const friday = explainBalance(shop, BUSINESS_PAYROLL_DATE);
    expect(friday).toMatchObject({
      startingBalanceToday: 1_35_000,
      datedOut: [
        { name: "Supplier advance", date: "2027-01-07", amount: 40_000 },
        { name: "Payroll", date: BUSINESS_PAYROLL_DATE, amount: 85_000 },
      ],
      datedIn: [],
      heldIncome: [],
      dailySpending: 0,
      balanceAtEndOfDay: 10_000,
      belowMinimumBy: 15_000,
    });

    const monday = explainBalance(shop, "2027-01-11");
    expect(monday.heldIncome).toEqual([{ name: "Order 204", date: "2027-01-11", amount: 1_20_000 }]);
    expect(monday.dailySpending).toBe(0);
    expect(monday.balanceAtEndOfDay).toBe(10_000);
  });
});

it("gives next month the same amount as Today's calendar, not the average month", () => {
  const state = sampleState(SAMPLE_TODAY);
  const app = { ...sampleApp(), core: state };
  const days = calendarMonth("2027-01-01", app, state, { category: String, unplanned: "", saved: "" });
  const left = days.reduce((sum, day) => sum + day.in - day.out - day.saved, 0);
  const { nextMonth, monthlyTotals } = moneyOverview(state);
  expect(nextMonth).toEqual({ month: "2027-01", leftAfterSaving: Math.round(left) });
  expect(nextMonth.leftAfterSaving).not.toBe(monthlyTotals.leftAfterSaving);
});
