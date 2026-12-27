import { expect, it, vi } from "vitest";
import { whatIf } from "./explain";
import { forecast, lowestPoint } from "./forecast";
import { mostSaving } from "./most-saving";
import { understand } from "../../components/ask/understand";
import { outlastsPay } from "./purchase";
import { SAMPLE_TODAY, sampleState } from "./sample";
import { sampleStateForRole } from "./samples";
import { findCuts, monthlySurplus } from "./savings";

const me = sampleState(SAMPLE_TODAY);
const rider = sampleStateForRole("delivery");
const shop = sampleStateForRole("business");

it("doesn't call an amount safe to save only because no goal can take it", () => {
  expect(mostSaving(rider)).toBe(0);
  expect(mostSaving(me)).toBe(18_200);
  expect(whatIf(rider, { monthlySaving: 5_000 }).after.staysAboveMinimum).toBe(false);
  expect(whatIf(me, { monthlySaving: 18_200 }).after.staysAboveMinimum).toBe(true);
});

it("counts dated payments out in what is left each month", () => {
  const released = { ...shop, dated: shop.dated!.map((item) => ({ ...item, held: false })) };
  // 1,20,000 in, 1,25,000 out, over 12 months.
  expect(monthlySurplus(released)).toBe(-417);
  expect(monthlySurplus(me)).toBe(18_208);
});

it("moves a bonus to a goal on the day it arrives, not before", () => {
  const { after, goalDatesIfSavingsStayTheSame: dates } = whatIf(me, {
    oneOff: { direction: "in", amount: 30_000, date: "2027-03-10" }, moveToGoal: { goalId: "laptop", amount: 30_000 },
  });
  expect(after).toMatchObject({ staysAboveMinimum: true, firstDayBelowMinimum: null });
  expect(dates.goals[0].daysSooner).toBeGreaterThan(0);

  // Enough to fill the goal, so it is reached that day and no sooner.
  const full = whatIf(me, { oneOff: { direction: "in", amount: 68_000, date: "2027-03-10" }, moveToGoal: { goalId: "laptop", amount: 68_000 } });
  expect(full.goalDatesIfSavingsStayTheSame.goals[0].newDate).toBe("2027-03-10");
  // Moved today, it still has to come out of today's balance.
  expect(whatIf(me, { moveToGoal: { goalId: "laptop", amount: 30_000 } }).after.firstDayBelowMinimum?.date).toBe(SAMPLE_TODAY);
});

it("knows when an EMI runs past the last payout in the plan", () => {
  const emi = (months: number) => ({ months, perMonth: 1_500, payToday: 0 });
  expect(outlastsPay(rider, emi(24))).toBe(false);
  expect(outlastsPay(rider, emi(36))).toBe(true);
  expect(outlastsPay(me, emi(120))).toBe(false);
});

it("tries a bounded number of cuts, however many bills could stop", () => {
  const bills = Array.from({ length: 60 }, (_, i) => ({
    id: `extra-${i}`, name: `Extra ${i}`, direction: "out" as const, amount: 10 + i, day: 1, flexibility: "stoppable" as const,
  }));
  const tried = vi.fn(() => false);
  // Every group of 3 from 60 is over 34,000 forecasts, and froze the page.
  expect(findCuts({ ...me, recurring: [...me.recurring, ...bills] }, [], tried)).toBeNull();
  expect(tried).toHaveBeenCalledTimes(92);
});

it("keeps the sample's own forecast as it was", () => {
  expect(lowestPoint(forecast(rider)).low).toBe(1_080);
});

it("asks for a shorter EMI when a typed one runs past the rider's pay", () => {
  const read = (months: number) => understand(`Can I buy a 40,000 phone on an EMI of 1,800 for ${months} months?`, { ...rider, turns: [], mentioned: [] });
  expect(read(36)).toMatchObject({ tool: "purchase", inputs: { emi: undefined }, wantsEmi: true });
  expect(read(24)).toMatchObject({ tool: "purchase", inputs: { emi: { months: 24, perMonth: 1_800 } }, wantsEmi: false });
});
