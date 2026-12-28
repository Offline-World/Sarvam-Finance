import { expect, it, vi } from "vitest";
import { negativeAmount } from "@/agent/numbers";
import { forecast } from "@/lib/money/forecast";
import { goalPlans } from "@/lib/money/plans";
import { SHOWN_ROLES } from "@/lib/money/roles";
import { sampleStateForRole } from "@/lib/money/samples";
import type { MoneyState } from "@/lib/money/types";
import { sentence } from "../priya/readback";
import { pitchFor } from "../savings/pitch";
import { moneyState, spendingRoom } from "./plan";
import { sampleApp } from "./store";
import { isTooLarge, readNumber } from "./ui";

vi.mock("server-only", () => ({}));

/** Found by a tester on 28 December 2026: more goes to goals each month than is left after the bills. */
const stretched: MoneyState = {
  ...sampleStateForRole("me"),
  balance: 20_000,
  minimumBalance: 5_000,
  recurring: [
    { id: "salary", name: "Salary", direction: "in", amount: 48_000, day: 7, flexibility: "fixed" },
    { id: "rent", name: "Rent", direction: "out", amount: 38_000, day: 9, flexibility: "fixed" },
  ],
  habits: [{ id: "groceries", name: "Groceries", perDay: 290, flexibility: "fixed" }],
  monthlySaving: 8_000,
  savingDay: 8,
};

it("counts the whole year when it says how much is missing", () => {
  const { free, needed, minimum, balance } = spendingRoom(stretched);
  const lowest = Math.min(...forecast(stretched).map(({ low }) => low));
  expect(free).toBe(0);
  expect(needed).toBe(Math.ceil(balance - lowest));
  // With what is missing added today, no day of the year is short.
  const enough = { ...stretched, balance: needed + minimum };
  expect(Math.min(...forecast(enough).map(({ low }) => low))).toBeGreaterThanOrEqual(minimum - 1);
});

it("offers a saving there is money for when today's plan empties the bank", () => {
  const { plans, suggested } = goalPlans(stretched)!;
  expect(plans[0]).toMatchObject({ id: "now", safe: false });
  expect(suggested).toBe("less");
  const less = plans.find(({ id }) => id === "less")!;
  expect(less.safe).toBe(true);
  expect(less.state.monthlySaving).toBeGreaterThan(0);
  expect(less.state.monthlySaving).toBeLessThan(stretched.monthlySaving);
});

it("fills the laptop before the car, 40 to 60, as the plan now says", () => {
  const [now] = goalPlans(sampleStateForRole("me"))!.plans;
  // By hand: 95,000 fills the reserve on 2 July 2027, then 6,000 and 9,000 a month.
  expect(now.goals.map(({ id, reachedOn }) => [id, reachedOn])).toEqual([["laptop", "2028-06-02"], ["car", "2028-11-02"]]);
});

it("tells a number that is too large from one below zero", () => {
  expect(readNumber("999999999999")).toBeNaN();
  expect(isTooLarge("999999999999")).toBe(true);
  expect(isTooLarge("-5")).toBe(false);
  expect(isTooLarge("abc")).toBe(false);
});

it.each([
  ["Can I buy a phone for −₹25,000?", 25_000], ["buy a phone for -25000", 25_000], ["phone -₹ 25,000", 25_000], ["-₹1 lakh laptop", 1_00_000],
  ["a phone for ₹20,000 - 25,000", null], ["a phone on 2027-01-05 for 20000", null], ["buy an iPhone-15 for 60000", null], ["Can I buy a ₹40,000 phone?", null],
])("reads the minus in %s", (text, amount) => expect(negativeAmount(text)).toBe(amount));

it.each(SHOWN_ROLES)("gives %s something to save, in words with every figure in them", (role) => {
  const app = sampleApp(role);
  const { request, facts } = pitchFor(app, moneyState(app), "en");
  expect(request.kind).toBe({ me: "cuts", delivery: "spending", business: "supplier" }[role]);
  const words = sentence(request);
  expect(words).not.toMatch(/undefined|NaN|\{/);
  for (const { value } of facts) for (const amount of value.match(/₹[\d,]+/g) ?? []) expect(words).toContain(amount);
});
