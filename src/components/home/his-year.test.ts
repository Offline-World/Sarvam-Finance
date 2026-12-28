import { describe, expect, it } from "vitest";
import { addDays, daysBetween } from "@/lib/money/dates";
import { forecast } from "@/lib/money/forecast";
import { comparePurchase } from "@/lib/money/purchase";
import { BUSINESS_PAYROLL_DATE } from "@/lib/money/samples";
import { dailySpending, dateOf, HIM, LAST, lowestDay, movesOn, SAME_FROM, YEARS } from "./his-year";
import { PHONE_PRICE } from "./board-rows";
import { STORY_PHONE_ON } from "./story";

const { buys, waits } = YEARS;
const moves = (date: string, phoneOn = buys.phoneOn) => movesOn(HIM, date, phoneOn).map(({ name, amount }) => [name, amount]);
const low = (year: typeof buys, date: string) => year.lows[daysBetween(HIM.today, date)];

describe("what happens on a day of his year", () => {
  it("is what his plan says", () => {
    expect(moves("2027-01-01")).toEqual([["ownSalary", 65_000]]);
    expect(moves("2027-01-02")).toEqual([["trainPhone", -40_000], ["trainSavings", -15_000]]);
    expect(moves("2027-01-03")).toEqual([["billRent", -16_000], ["trainParents", -8_000]]);
    expect(moves("2027-01-05")).toEqual([["trainBike", -4_200]]);
  });
  it("is nothing on a quiet day, when he only spends as usual", () => {
    expect(moves("2027-01-04")).toEqual([]);
    expect(dailySpending(HIM)).toBe(460);
  });
  it("has the phone on 2 January, or on 2 October if he waits, and never today", () => {
    expect([buys.phoneOn, waits.phoneOn]).toEqual(["2027-01-02", "2027-10-02"]);
    expect(moves("2026-12-26")).toEqual([]);
    expect(moves("2027-01-02", waits.phoneOn)).toEqual([["trainSavings", -15_000]]);
    expect(moves("2027-10-02", waits.phoneOn)).toEqual([["trainPhone", -40_000], ["trainSavings", -15_000]]);
  });
  it("accounts for every rupee of the balance, in both years", () => {
    for (const { phoneOn } of [buys, waits]) {
      const days = forecast(HIM, { through: dateOf(LAST), payments: [{ date: phoneOn, amount: PHONE_PRICE }] });
      let balance = HIM.balance;
      for (const [i, { date, balance: expected }] of days.entries()) {
        balance += movesOn(HIM, date, phoneOn).reduce((sum, move) => sum + move.amount, 0) - (i ? dailySpending(HIM) : 0);
        expect(balance, date).toBeCloseTo(expected);
      }
    }
  });
});

describe("his two years", () => {
  it("run for 365 days, to 25 December", () => {
    expect([buys.lows.length, waits.lows.length, dateOf(LAST)]).toEqual([365, 365, "2027-12-25"]);
  });
  it("have 181 days below his minimum if he buys on 2 January, and none if he waits", () => {
    expect([buys.below, waits.below]).toEqual([181, 0]);
  });
  it("are the same from the day he waits for, and he buys on 2 January the day after his salary", () => {
    expect(dateOf(SAME_FROM)).toBe(waits.phoneOn);
    expect(buys.lows[SAME_FROM - 1]).toBeLessThan(waits.lows[SAME_FROM - 1]);
    expect(buys.phoneOn).toBe(STORY_PHONE_ON);
  });
  it("move no goal if he waits, as the page says", () => {
    const wait = comparePurchase(HIM, { price: PHONE_PRICE }).find(({ kind }) => kind === "wait")!;
    expect([wait.safe, wait.payments[0].date]).toEqual([true, waits.phoneOn]);
    expect(wait.goalDelays.every(({ days }) => days === 0)).toBe(true);
  });
  it("leave him this much on the first days", () => {
    const dates = ["2026-12-26", "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-05"];
    expect(dates.map((date) => low(buys, date))).toEqual([18_000, 15_240, 24_780, 320, -4_800]);
    expect(dates.map((date) => low(waits, date))).toEqual([18_000, 15_240, 64_780, 40_320, 35_200]);
  });
  it("are tightest just before a salary", () => {
    const tightest = ({ lows }: typeof buys) => [addDays(HIM.today, lowestDay(lows)), Math.min(...lows)];
    expect(tightest(buys)).toEqual(["2027-02-01", -21_820]);
    expect(tightest(waits)).toEqual(["2027-11-01", 7_400]);
  });
});

it("calls the shop's payday a Friday, as her door does", () => {
  expect(new Date(BUSINESS_PAYROLL_DATE).getUTCDay()).toBe(5);
});
