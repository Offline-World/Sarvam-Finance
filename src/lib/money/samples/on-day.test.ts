import { expect, it } from "vitest";
import { addDays, addMonths, type ISODate } from "../dates";
import { checkDay } from "../dispatch";
import { forecast, isSafe } from "../forecast";
import { cashFlowSafety } from "../safety";
import { SAMPLE_TODAY } from "../sample";
import { slowWeekCheck } from "../slow-week-check";
import { validateMoneyState } from "../validate";
import { weekdayOf } from "../weekdays";
import { sampleStateForRole, sampleStateOn } from "./index";

const roles = ["me", "delivery", "business"] as const;
const DAYS = Array.from({ length: 425 }, (_, i): ISODate => addDays(SAMPLE_TODAY, i));

it("is the written sample on the day it was written for", () => {
  for (const role of roles) expect(sampleStateOn(role, SAMPLE_TODAY)).toEqual(sampleStateForRole(role));
});

it("takes out what was spent and adds what came in since", () => {
  const me = sampleStateOn("me", "2026-12-29");
  expect(me).toMatchObject({ today: "2026-12-29", balance: 16_620 });
  expect(cashFlowSafety(me).safeSpendingToday).toBe(10_240);
  const rider = sampleStateOn("delivery", "2026-12-29");
  expect(rider.balance).toBe(4_800 - 3 * 420 + 5_200);
  expect(rider.dated![0]).toMatchObject({ name: "Week 2 payout", date: "2027-01-04" });
  // Saved on the 2nd: all of it goes to the reserve until that is full.
  expect(sampleStateOn("me", "2027-01-02").reserve.saved).toBe(60_000);
});

it("still shows Ravi what a slow week does, and starts him on the right day after a short February", () => {
  expect(slowWeekCheck(sampleStateOn("delivery", "2026-12-29"), { payout: 3_000 })).toMatchObject({ usualPayout: 5_200, extraNeeded: 2_120 });
  expect(sampleStateOn("delivery", "2030-03-01").today).toBe("2030-03-01");
});

it("keeps every story working on every day for 14 months", () => {
  for (const day of DAYS) {
    const [me, rider, shop] = roles.map((role) => sampleStateOn(role, day));
    for (const state of [me, rider, shop]) {
      validateMoneyState(state);
      expect(state.today, day).toBe(day);
      expect((state.dated ?? []).every(({ date }) => date > day), day).toBe(true);
    }
    expect(isSafe(me, forecast(me, { through: addDays(day, 60) })), `me ${day}`).toBe(true);
    expect(isSafe(rider, forecast(rider, { through: addDays(day, 60) })), `rider ${day}`).toBe(true);
    expect(rider.dated!.every(({ date }) => weekdayOf(date) === 1), day).toBe(true);
    const payroll = shop.dated!.find(({ id }) => id === "payroll")!;
    expect(weekdayOf(payroll.date), day).toBe(5);
    expect(payroll.date <= addDays(day, 14), day).toBe(true);
    expect(checkDay(shop, payroll.date), day).toMatchObject({ left: 10_000, short: 15_000 });
  }
  expect(DAYS.at(-1)! > addMonths(SAMPLE_TODAY, 13)).toBe(true);
}, 20_000);
