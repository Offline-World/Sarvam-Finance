import { describe, expect, it } from "vitest";
import { mostSaving } from "@/lib/money/most-saving";
import { SAMPLE_TODAY } from "@/lib/money/sample";
import { compareSlowWeek } from "@/lib/money/slow-week";
import { deliverySampleState, sampleStateForRole, SLOW_WEEK_PAYOUT } from "@/lib/money/samples";
import { boardMoves, phoneAnswer } from "./board-rows";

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

describe("the sample figures", () => {
  it("gives the most that can be saved and what the phone does to the goals", () => {
    expect(mostSaving(sampleStateForRole("me"))).toBe(18_200);
    expect(phoneAnswer(sampleStateForRole("me"))).toEqual({ safe: true, days: 61 });
  });
  it("tells of the same slow week as the rider's board", () => {
    const week = compareSlowWeek(deliverySampleState(SAMPLE_TODAY))!;
    expect(week.slow.payoutAmount).toBe(SLOW_WEEK_PAYOUT);
    expect([week.usual.tightest.left, week.slow.tightest.left]).toEqual([1_080, -420]);
  });
});
