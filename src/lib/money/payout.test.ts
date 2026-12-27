import { describe, expect, it } from "vitest";
import { isWeek, partsDiffer, payoutDue, type PayoutWeek } from "./payout";
import { SAMPLE_TODAY } from "./sample";
import { deliverySampleState } from "./samples";

describe("the parts of a payout", () => {
  const parts = { gross: 3_600, incentives: 450, deductions: 350, net: 3_700 };

  it("add up within ₹1", () => {
    expect(partsDiffer(parts)).toBe(false);
    expect(partsDiffer({ ...parts, net: 3_701 })).toBe(false);
    expect(partsDiffer({ ...parts, net: 3_699 })).toBe(false);
    expect(partsDiffer({ ...parts, net: 3_702 })).toBe(true);
  });

  it("count a missing extra as nothing, and can't be checked without gross or net", () => {
    expect(partsDiffer({ ...parts, incentives: null })).toBe(true);
    expect(partsDiffer({ gross: 3_700, incentives: null, deductions: null, net: 3_700 })).toBe(false);
    expect(partsDiffer({ ...parts, gross: null })).toBe(false);
    expect(partsDiffer({ ...parts, net: null })).toBe(false);
  });
});

it("takes a week to be at most 7 days, in order", () => {
  expect(isWeek("2026-12-22", "2026-12-28")).toBe(true);
  expect(isWeek("2026-12-22", "2026-12-22")).toBe(true);
  expect(isWeek("2026-12-22", "2026-12-29")).toBe(false);
  expect(isWeek("2026-12-28", "2026-12-22")).toBe(false);
});

describe("the payout due for a week", () => {
  // Payouts on 28 December, 4 January, 11 January and so on.
  const dated = deliverySampleState(SAMPLE_TODAY).dated!;
  const due = (start: string, end: string, paidOn?: string, today = SAMPLE_TODAY) => {
    const found = payoutDue(dated, { start, end, paidOn } satisfies PayoutWeek, today);
    return found.kind === "due" ? found.payment.date : found.kind;
  };

  it("is the one on the payout date, or else the one inside the week", () => {
    expect(due("2026-12-22", "2026-12-28", "2026-12-28")).toBe("2026-12-28");
    expect(due("2026-12-22", "2026-12-28")).toBe("2026-12-28");
    expect(due("2026-12-21", "2026-12-27", "2026-12-28")).toBe("2026-12-28");
    // Paid a day later than planned.
    expect(due("2026-12-21", "2026-12-27", "2026-12-29")).toBe("2026-12-28");
  });

  it("doesn't take the week before's payout when this one is paid after the week", () => {
    expect(due("2026-12-28", "2027-01-03", "2027-01-04")).toBe("2027-01-04");
    expect(due("2026-12-28", "2027-01-03", "2027-01-05")).toBe("2027-01-04");
    expect(due("2026-12-28", "2027-01-03")).toBe("none");
  });

  it("is still due when the week is over but its money comes later", () => {
    expect(due("2026-12-15", "2026-12-21", "2026-12-28")).toBe("2026-12-28");
  });

  it("is already in the balance once it has been paid, or the week is over and no payout date is given", () => {
    expect(due("2026-12-15", "2026-12-21")).toBe("paid");
    expect(due("2026-12-15", "2026-12-21", "2026-12-24")).toBe("paid");
    expect(due("2026-12-22", "2026-12-28", "2026-12-26")).toBe("paid");
    expect(due("2026-12-22", "2026-12-28", undefined, "2026-12-28")).toBe("paid");
  });

  it("is none when the plan has none, or two would fit", () => {
    const week = { start: "2026-12-22", end: "2026-12-28" };
    expect(payoutDue([], week, SAMPLE_TODAY)).toEqual({ kind: "none" });
    expect(payoutDue([dated[0], { ...dated[0], id: "extra", date: "2026-12-27" }], week, SAMPLE_TODAY)).toEqual({ kind: "none" });
    expect(payoutDue([{ ...dated[0], direction: "out" }], week, SAMPLE_TODAY)).toEqual({ kind: "none" });
  });
});
