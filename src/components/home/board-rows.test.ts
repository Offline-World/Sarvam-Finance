import { describe, expect, it } from "vitest";
import { addDays, daysBetween } from "@/lib/money/dates";
import { mostSaving } from "@/lib/money/most-saving";
import { SAMPLE_TODAY } from "@/lib/money/sample";
import { compareSlowWeek } from "@/lib/money/slow-week";
import { deliverySampleState, sampleStateForRole, SLOW_WEEK_PAYOUT } from "@/lib/money/samples";
import { boardMoves, fitRows, payrollAnswer, phoneAnswer, phoneBestDay, purchaseMoves, yearAfterPhone } from "./board-rows";
import { TRAIN_STEP } from "./year-train";

const short = (role: "me" | "delivery" | "business") =>
  boardMoves(sampleStateForRole(role), 5).map(({ date, name, amount, status }) => [date, name, amount, status]);

describe("the board's rows", () => {
  it("starts with the bank, then the next moves of the salaried sample", () => {
    expect(short("me")).toEqual([
      ["2026-12-26", null, 18_000, "today"],
      ["2027-01-01", "Salary", 65_000, "onTime"],
      ["2027-01-03", "Rent", -16_000, "onTime"],
      ["2027-01-03", "Money to parents", -8_000, "onTime"],
      ["2027-01-05", "Bike EMI", -4_200, "onTime"],
    ]);
  });
  it("shows the rider's payouts and bills", () => {
    expect(short("delivery")).toEqual([
      ["2026-12-26", null, 4_800, "today"],
      ["2026-12-28", "Week 1 payout", 5_200, "onTime"],
      ["2027-01-04", "Week 2 payout", 5_200, "onTime"],
      ["2027-01-05", "Room rent", -4_500, "onTime"],
      ["2027-01-10", "Bike EMI", -2_900, "onTime"],
    ]);
  });
  it("marks the bike EMI in a slow week", () => {
    const rows = boardMoves(deliverySampleState(SAMPLE_TODAY, SLOW_WEEK_PAYOUT), 5);
    expect(rows.find((row) => row.name === "Bike EMI")?.status).toBe("tooLow");
  });
  it("marks a payday that goes below the minimum, and money that is held", () => {
    expect(short("business")).toEqual([
      ["2026-12-26", null, 1_35_000, "today"],
      ["2027-01-07", "Supplier advance", -40_000, "onTime"],
      ["2027-01-08", "Payroll", -85_000, "tooLow"],
      ["2027-01-11", "Order 204", 1_20_000, "held"],
    ]);
  });
});

describe("a phone board of four rows", () => {
  it("keeps the row that is in trouble, in date order", () => {
    const slow = boardMoves(deliverySampleState(SAMPLE_TODAY, SLOW_WEEK_PAYOUT), 5);
    expect(fitRows(slow, 4).map((row) => row.name)).toEqual([null, "Week 1 payout", "Week 2 payout", "Bike EMI"]);
  });
  it("shows the whole of the shop's Friday, with the held money", () => {
    const shop = boardMoves(sampleStateForRole("business"), 5);
    expect(fitRows(shop, 4)).toEqual(shop);
  });
  it("is otherwise the first four", () => {
    const rows = boardMoves(sampleStateForRole("me"), 5);
    expect(fitRows(rows, 4)).toEqual(rows.slice(0, 4));
  });
});

describe("the board after a question about buying", () => {
  const rows = (role: "me" | "business", request: Parameters<typeof purchaseMoves>[1]) =>
    purchaseMoves(sampleStateForRole(role), request).map(({ date, amount, status }) => [date, amount, status]);
  const bank = ["2026-12-26", 18_000, "today"];

  it("shows the day they asked about and the best day", () => {
    expect(rows("me", { price: 40_000, payOn: "2027-02-03" })).toEqual([bank, ["2027-02-03", -40_000, "onTime"], ["2027-10-02", -40_000, "best"]]);
    expect(rows("me", { price: 40_000 })).toEqual([bank, ["2026-12-26", -40_000, "tooLow"], ["2027-10-02", -40_000, "best"]]);
  });
  it("shows one row when today is best, or when no day is safe", () => {
    expect(rows("me", { price: 500 })).toEqual([bank, ["2026-12-26", -500, "best"]]);
    expect(rows("business", { price: 8_000 }).slice(1)).toEqual([["2026-12-26", -8_000, "tooLow"]]);
  });
});

describe("the year the trust story draws", () => {
  it("has 188 days below the minimum when the phone is paid today", () => {
    const state = sampleStateForRole("me");
    const year = yearAfterPhone(state);
    expect(year).toHaveLength(365);
    expect(year.filter((low) => low < state.minimumBalance)).toHaveLength(188);
  });
});

describe("the train through the year", () => {
  const state = sampleStateForRole("me");
  const lowDays = (payOn: string) => yearAfterPhone(state, payOn).filter((low) => low < state.minimumBalance).length;

  it("has fewer low days the later the phone is paid, and none at the last stop", () => {
    expect(["2026-12-26", "2027-03-06", "2027-06-12", "2027-09-04", "2027-10-02"].map(lowDays)).toEqual([188, 123, 46, 2, 0]);
  });
  it("ends on the best day the app gives, a whole number of steps away", () => {
    expect(phoneBestDay(state)).toBe("2027-10-02");
    expect(daysBetween(state.today, phoneBestDay(state)) % TRAIN_STEP).toBe(0);
  });
  it("never gets worse on the way, so dragging back and forth makes sense", () => {
    const stops = Array.from({ length: 41 }, (_, week) => lowDays(addDays(state.today, week * TRAIN_STEP)));
    expect(stops).toEqual(stops.toSorted((a, b) => b - a));
    expect(stops.indexOf(0)).toBe(40);
  });
});

describe("the big number beside it", () => {
  it("gives the most that can be saved and what the phone does to the goals", () => {
    expect(mostSaving(sampleStateForRole("me"))).toBe(18_200);
    expect(phoneAnswer(sampleStateForRole("me"))).toEqual({ safe: true, days: 61 });
  });
  it("tells of the same slow week as the rider's board", () => {
    const week = compareSlowWeek(deliverySampleState(SAMPLE_TODAY))!;
    expect(week.slow.payoutAmount).toBe(SLOW_WEEK_PAYOUT);
    expect([week.usual.tightest.left, week.slow.tightest.left]).toEqual([1_080, -420]);
  });
  it("says what Friday leaves", () => {
    expect(payrollAnswer(sampleStateForRole("business"))).toMatchObject({ left: 10_000, short: 15_000, held: 1_20_000 });
  });
});
