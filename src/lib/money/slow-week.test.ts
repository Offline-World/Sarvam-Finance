import { describe, expect, it } from "vitest";
import { SAMPLE_TODAY, sampleState } from "./sample";
import { SLOW_WEEK_PAYOUT, USUAL_WEEK_PAYOUT, deliverySampleState } from "./samples";
import { compareSlowWeek } from "./slow-week";

describe("compareSlowWeek", () => {
  it("matches the PLAN.md delivery demo: usual stays safe, ₹1,500 less hits ₹0 on 10 January", () => {
    const usual = deliverySampleState(SAMPLE_TODAY, USUAL_WEEK_PAYOUT);
    const result = compareSlowWeek(usual);
    expect(result).not.toBeNull();
    expect(result!.payoutId).toBe("week-1");
    expect(result!.payoutDate).toBe("2026-12-28");
    expect(result!.drop).toBe(1_500);

    expect(result!.usual.payoutAmount).toBe(USUAL_WEEK_PAYOUT);
    expect(result!.usual.firstShort).toBeNull();

    expect(result!.slow.payoutAmount).toBe(SLOW_WEEK_PAYOUT);
    expect(result!.slow.firstShort).toEqual({
      date: "2027-01-10",
      left: 0,
      short: 1_000,
    });
    expect(result!.slow.tightest).toEqual({
      date: "2027-01-11",
      left: -420,
      short: 1_420,
    });
    expect(result!.bufferNeeded).toBe(1_420);
  });

  it("clamps payout at zero and handles plans without upcoming dated income", () => {
    const usual = deliverySampleState(SAMPLE_TODAY);
    const zeroed = compareSlowWeek(usual, { drop: 10_000 });
    expect(zeroed?.slow.payoutAmount).toBe(0);
    expect(zeroed?.drop).toBe(USUAL_WEEK_PAYOUT);

    expect(compareSlowWeek(sampleState(SAMPLE_TODAY))).toBeNull();
    expect(compareSlowWeek(usual, { payoutId: "missing" })).toBeNull();
  });

  it("rejects negative drop or watch date before today", () => {
    const usual = deliverySampleState(SAMPLE_TODAY);
    expect(() => compareSlowWeek(usual, { drop: -100 })).toThrow();
    expect(() => compareSlowWeek(usual, { through: "2026-12-01" })).toThrow();
  });
});
