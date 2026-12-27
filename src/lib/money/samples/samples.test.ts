import { describe, expect, it } from "vitest";
import { addMonths } from "../dates";
import { checkDay, firstShortDay, mostToPay, withDated } from "../dispatch";
import { forecast } from "../forecast";
import { SHOWN_ROLES } from "../roles";
import { SAMPLE_TODAY } from "../sample";
import { validateMoneyState } from "../validate";
import {
  BUSINESS_ADVANCE_DATE,
  BUSINESS_PAYROLL_DATE,
  SLOW_WEEK_PAYOUT,
  USUAL_WEEK_PAYOUT,
  businessSampleState,
  deliverySampleState,
  sampleStateForRole,
} from "./index";

describe("business sample", () => {
  it("validates and matches all four Friday Dispatch answers from PLAN.md", () => {
    const shop = businessSampleState(SAMPLE_TODAY);
    expect(() => validateMoneyState(shop)).not.toThrow();
    expect(checkDay(shop, BUSINESS_PAYROLL_DATE)).toEqual({
      date: BUSINESS_PAYROLL_DATE,
      left: 10_000,
      short: 15_000,
    });
    const paidMonday = withDated(shop, "order-204", { held: false });
    expect(checkDay(paidMonday, BUSINESS_PAYROLL_DATE).left).toBe(10_000);
    expect(forecast(paidMonday, { through: "2027-01-11" }).at(-1)?.balance).toBe(1_30_000);
    expect(
      checkDay(withDated(shop, "order-204", { held: false, date: BUSINESS_ADVANCE_DATE }), BUSINESS_PAYROLL_DATE),
    ).toMatchObject({ left: 1_30_000, short: 0 });
    expect(mostToPay(shop, "advance", BUSINESS_PAYROLL_DATE)).toBe(25_000);
  });
});

describe("delivery sample", () => {
  it("validates both usual and slow weeks", () => {
    const usual = deliverySampleState(SAMPLE_TODAY, USUAL_WEEK_PAYOUT);
    const slow = deliverySampleState(SAMPLE_TODAY, SLOW_WEEK_PAYOUT);
    expect(() => validateMoneyState(usual)).not.toThrow();
    expect(() => validateMoneyState(slow)).not.toThrow();
    expect(usual.dated).toHaveLength(160);
    expect(firstShortDay(usual, addMonths(SAMPLE_TODAY, 12))).toBeNull();
    expect(firstShortDay(slow, "2027-01-20")).toMatchObject({
      date: "2027-01-10",
      left: 0,
      short: 1_000,
    });
  });
});

describe("sampleStateForRole", () => {
  it("returns a valid state for every shown role", () => {
    for (const role of SHOWN_ROLES) {
      expect(() => validateMoneyState(sampleStateForRole(role, SAMPLE_TODAY))).not.toThrow();
    }
  });
});
