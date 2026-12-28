import { describe, expect, it } from "vitest";
import { addDays, daysBetween } from "@/lib/money/dates";
import { comparePurchase } from "@/lib/money/purchase";
import { BUSINESS_PAYROLL_DATE } from "@/lib/money/samples";
import { dateOf, HIM, LAST, lowestDay, monthsOf, YEARS } from "./his-year";
import { PHONE_PRICE } from "./board-rows";
import { STORY_PHONE_ON } from "./story";

const { buys, waits } = YEARS;
const low = (year: typeof buys, date: string) => year.lows[daysBetween(HIM.today, date)];

describe("his two years", () => {
  it("run for 365 days, to 25 December", () => {
    expect([buys.lows.length, waits.lows.length, dateOf(LAST)]).toEqual([365, 365, "2027-12-25"]);
  });
  it("have 181 days below his minimum if he buys on 2 January, and none if he waits", () => {
    expect([buys.below, waits.below]).toEqual([181, 0]);
  });
  it("have the phone on 2 January, the day after his salary, or on 2 October if he waits", () => {
    expect([buys.phoneOn, waits.phoneOn]).toEqual(["2027-01-02", "2027-10-02"]);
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

describe("his months", () => {
  const [ifBuys, ifWaits] = [monthsOf(buys.lows), monthsOf(waits.lows)];
  it("are the twelve of 2027", () => {
    expect(ifBuys.map(({ date }) => date)).toEqual(Array.from({ length: 12 }, (_, i) => `2027-${String(i + 1).padStart(2, "0")}-01`));
  });
  it("each show the least he has on any day", () => {
    expect(ifBuys.map((month) => month.low)).toEqual([-21_360, -21_820, -17_500, -14_560, -11_160, -8_220, -4_820, -1_880, 1_060, 4_460, 7_400, 10_800]);
    expect(Math.min(...ifWaits.map((month) => month.low))).toBe(7_400);
  });
  it("are too tight in 10 of 12 if he buys, and in none if he waits", () => {
    const tight = (months: typeof ifBuys) => months.filter((month) => month.low < HIM.minimumBalance).length;
    expect([tight(ifBuys), tight(ifWaits)]).toEqual([10, 0]);
  });
});

it("calls the shop's payday a Friday, as her door does", () => {
  expect(new Date(BUSINESS_PAYROLL_DATE).getUTCDay()).toBe(5);
});
