import { describe, expect, it } from "vitest";
import { addMonths, dayInMonth, monthlyDates, todayFrom } from "./dates";
import { earliestSafeDate, forecast, isSafe, lowestPoint, spareMoney } from "./forecast";
import { forecastSaving } from "./goals";
import type { MoneyState, Recurring } from "./types";

const salary: Recurring = { id: "pay", name: "Salary", direction: "in", amount: 50_000, day: 1, flexibility: "fixed" };
const rent: Recurring = { id: "rent", name: "Rent", direction: "out", amount: 20_000, day: 5, flexibility: "fixed" };

function person(overrides: Partial<MoneyState> = {}): MoneyState {
  return {
    today: "2026-12-25", balance: 10_000, minimumBalance: 2_000,
    recurring: [salary, rent], habits: [], reserve: { target: 0, saved: 0 }, goals: [],
    monthlySaving: 0, savingDay: 2, ...overrides,
  };
}
const on = (state: MoneyState, date: string) => forecast(state).find((day) => day.date === date)!;

describe("dates", () => {
  it("moves day 31 to the end of short months and back", () => {
    expect(monthlyDates("2026-12-31", "2027-04-30", 31)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
    expect(dayInMonth("2028-01-15", 1, 30)).toBe("2028-02-29");
    expect(addMonths("2026-12-31", 2)).toBe("2027-02-28");
  });
  it.each([
    ["2026-12-25T18:29:00Z", "2026-12-25"],
    ["2026-12-25T18:31:00Z", "2026-12-26"],
  ])("uses India's calendar date for %s", (instant, expected) => {
    expect(todayFrom(new Date(instant))).toBe(expected);
  });
  it("rejects dates that don't exist", () => {
    expect(() => addMonths("2027-02-30", 1)).toThrow("No such calendar date");
  });
});

describe("forecast", () => {
  it("matches a hand-worked month", () => {
    const state = person({ habits: [{ id: "food", name: "Food", perDay: 100, flexibility: "fixed" }] });
    expect(on(state, "2026-12-31").balance).toBe(9_400); // 10,000 - 6 x 100
    expect(on(state, "2027-01-01").balance).toBe(59_300); // + 50,000 - 100
    expect(on(state, "2027-01-05").balance).toBe(38_900); // - 20,000 - 4 x 100
  });
  it("counts a payment before salary that lands the same day", () => {
    const state = person({ balance: 15_000, recurring: [salary, { ...rent, day: 1 }] });
    expect(on(state, "2027-01-01")).toMatchObject({ low: -5_000, balance: 45_000 });
    expect(isSafe(state, forecast(state))).toBe(false);
  });
  it("skips dated pay for three months while keeping bills and resuming pay at the cutoff", () => {
    const state = person({ recurring: [], dated: [
      { id: "week-1", name: "Weekly payout", direction: "in", amount: 5_200, date: "2026-12-28" },
      { id: "repair", name: "Repair", direction: "out", amount: 3_000, date: "2027-01-05" },
      { id: "week-2", name: "Weekly payout", direction: "in", amount: 5_200, date: "2027-03-24" },
      { id: "week-3", name: "Weekly payout", direction: "in", amount: 5_200, date: "2027-03-25" },
    ] });
    const after = forecast(state, { monthsWithoutIncome: 3 });
    expect(on(state, "2026-12-28").balance).toBe(15_200);
    expect(after.find((day) => day.date === "2026-12-28")?.balance).toBe(10_000);
    expect(after.find((day) => day.date === "2027-03-24")?.balance).toBe(7_000);
    expect(after.find((day) => day.date === "2027-03-25")?.balance).toBe(12_200);
  });
  it("sees a shortfall late in the year", () => {
    const state = person({ recurring: [{ ...salary, amount: 19_000 }, rent] });
    expect(spareMoney(state)).toBe(0);
    expect(lowestPoint(forecast(state)).date > "2027-08-01").toBe(true);
  });
  it("keeps checking through the exact requested end when payments run longer", () => {
    const days = forecast(person(), {
      payments: [{ date: "2028-06-10", amount: 9_00_000 }], through: "2028-09-08",
    });
    expect(days.at(-1)!.date).toBe("2028-09-08");
    expect(lowestPoint(days).date).toBe("2028-06-10");
  });
  it("stops a loan after its last EMI", () => {
    const loan: Recurring = { ...rent, id: "loan", amount: 1_000, endsOn: "2027-02-05" };
    const withLoan = on(person({ recurring: [salary, loan] }), "2027-06-30").balance;
    expect(on(person({ recurring: [salary] }), "2027-06-30").balance - withLoan).toBe(2_000);
  });
  it("finds spare money and the first safe date", () => {
    expect(spareMoney(person())).toBe(8_000);
    expect(earliestSafeDate(person(), 8_000)).toBe("2026-12-25");
    // 30,000 is left after January's rent; paying on the 1st is unsafe until the salary has arrived.
    expect(earliestSafeDate(person(), 38_000)).toBe("2027-01-02");
    expect(earliestSafeDate(person(), 90_00_000)).toBeNull();
  });
  it("rejects a payment in the past", () => {
    expect(() => forecast(person(), { payments: [{ date: "2026-12-24", amount: 1 }] })).toThrow("before today");
  });
});

describe("saving", () => {
  const goals = [
    { id: "a", name: "Laptop", target: 6_000, saved: 0, wantedBy: "2027-03-31", share: 1 },
    { id: "b", name: "Bike", target: 30_000, saved: 0, wantedBy: "2027-04-30", share: 1 },
  ];
  const saver = person({ reserve: { target: 5_000, saved: 0 }, goals, monthlySaving: 5_000 });

  it("fills the reserve, then shares, then moves a finished goal's share on", () => {
    const plan = forecastSaving(saver);
    expect(plan.reserveFullOn).toBe("2027-01-02");
    // Feb, Mar: 2,500 each. Apr: laptop needs 1,000, so the bike gets 4,000. Then 5,000 a month.
    expect(plan.goals[0]).toMatchObject({ reachedOn: "2027-04-02", shortBy: 1_000 });
    expect(plan.goals[1]).toMatchObject({ reachedOn: "2027-09-02", shortBy: 21_000 });
    expect(plan.transfers.reduce((sum, t) => sum + t.amount, 0)).toBe(41_000);
  });
  it("takes each contribution out of the balance exactly once", () => {
    const without = on({ ...saver, monthlySaving: 0 }, "2027-12-20").balance;
    expect(without - on(saver, "2027-12-20").balance).toBe(41_000);
  });
  it("says so when a goal is never reached", () => {
    expect(forecastSaving({ ...saver, monthlySaving: 0 }).goals[0].reachedOn).toBeNull();
  });
  it("does not allocate savings to a goal with zero share", () => {
    const forecast = forecastSaving({ ...saver, goals: [{ ...goals[0], share: 0 }, goals[1]] });
    expect(forecast.goals[0]).toMatchObject({ reachedOn: null, shortBy: 6_000 });
    expect(forecast.goals[1].reachedOn).not.toBeNull();
  });
});
