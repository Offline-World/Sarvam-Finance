import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { checkDay, firstShortDay, mostToPay, withDated } from "./dispatch";
import { forecast } from "./forecast";
import { SAMPLE_TODAY, sampleState } from "./sample";
import type { MoneyState } from "./types";
import { validateMoneyState } from "./validate";

const FRIDAY = "2027-01-08";
const shop: MoneyState = {
  today: SAMPLE_TODAY,
  balance: 1_35_000,
  minimumBalance: 25_000,
  recurring: [],
  dated: [
    { id: "advance", name: "Supplier advance", direction: "out", amount: 40_000, date: "2027-01-07" },
    { id: "payroll", name: "Payroll", direction: "out", amount: 85_000, date: FRIDAY },
    { id: "order-204", name: "Order 204", direction: "in", amount: 1_20_000, date: "2027-01-11", held: true },
  ],
  habits: [],
  reserve: { target: 0, saved: 0 },
  goals: [],
  monthlySaving: 0,
  savingDay: 1,
};

describe("a shop's Friday", () => {
  it("leaves 10,000, which is 15,000 below the minimum", () => {
    expect(checkDay(shop, FRIDAY)).toEqual({ date: FRIDAY, left: 10_000, short: 15_000 });
  });
  it("isn't helped by a buyer who pays on Monday", () => {
    const paid = withDated(shop, "order-204", { held: false });
    expect(checkDay(paid, FRIDAY).left).toBe(10_000);
    expect(forecast(paid, { through: "2027-01-11" }).at(-1)?.balance).toBe(1_30_000);
  });
  it("clears when the buyer pays the day before", () => {
    expect(checkDay(withDated(shop, "order-204", { held: false, date: "2027-01-07" }), FRIDAY)).toMatchObject({ left: 1_30_000, short: 0 });
  });
  it("never counts held income", () => {
    expect(forecast(shop, { through: "2027-01-31" }).at(-1)?.balance).toBe(10_000);
  });
  it("finds the advance that keeps the minimum exactly", () => {
    expect(mostToPay(shop, "advance", FRIDAY)).toBe(25_000);
    expect(checkDay(withDated(shop, "advance", { amount: 25_000 }), FRIDAY)).toMatchObject({ left: 25_000, short: 0 });
  });
  it("checks every day from the payment to the chosen date, not just the end date", () => {
    const paidMonday = withDated(shop, "order-204", { held: false });
    expect(mostToPay(paidMonday, "advance", "2027-01-12")).toBe(25_000);
    expect(checkDay(withDated(paidMonday, "advance", { amount: 25_000 }), FRIDAY)).toMatchObject({ left: 25_000, short: 0 });
  });
});

describe("a delivery rider's week", () => {
  const rider = (firstWeek: number): MoneyState => ({
    ...shop,
    balance: 4_800,
    minimumBalance: 1_000,
    recurring: [
      { id: "rent", name: "Room rent", direction: "out", amount: 4_500, day: 5, flexibility: "fixed" },
      { id: "bike", name: "Bike EMI", direction: "out", amount: 2_900, day: 10, flexibility: "fixed" },
    ],
    habits: [{ id: "fuel-food", name: "Fuel and food", perDay: 420, flexibility: "fixed" }],
    dated: [2, 9, 16, 23, 30].map((days, week) => ({
      id: `week-${week + 1}`, name: `Week ${week + 1} payout`, direction: "in" as const,
      amount: week === 0 ? firstWeek : 5_200, date: addDays(SAMPLE_TODAY, days),
    })),
  });
  it("stays above the minimum in a usual week, and drops below it on the bike EMI day after a slow one", () => {
    expect(firstShortDay(rider(5_200), "2027-01-20")).toBeNull();
    expect(firstShortDay(rider(3_700), "2027-01-20")).toMatchObject({ date: "2027-01-10", left: 0, short: 1_000 });
  });
});

describe("numbers saved before dated payments existed", () => {
  it("still load and give the same forecast", () => {
    const old = sampleState(SAMPLE_TODAY);
    expect(() => validateMoneyState(old)).not.toThrow();
    expect(forecast(old)).toEqual(forecast({ ...old, dated: [] }));
  });
  it("refuses a dated payment without a real date", () => {
    expect(() => validateMoneyState({ ...shop, dated: [{ ...shop.dated![0], date: "soon" }] })).toThrow();
  });
});
