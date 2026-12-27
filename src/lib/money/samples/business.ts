import type { ISODate } from "../dates";
import { SAMPLE_TODAY } from "../sample";
import type { MoneyState } from "../types";

export const BUSINESS_ADVANCE_DATE: ISODate = "2027-01-07";
export const BUSINESS_PAYROLL_DATE: ISODate = "2027-01-08";
export const BUSINESS_ORDER_DATE: ISODate = "2027-01-11";

/**
 * Made-up small shop sample for Friday Dispatch (all numbers are dummy).
 * On `SAMPLE_TODAY` (2026-12-26): ₹1,35,000 in hand, ₹25,000 minimum,
 * supplier advance ₹40,000 on 7 Jan, payroll ₹85,000 on 8 Jan, and
 * order 204 (₹1,20,000) held pending delivery proof.
 */
export function businessSampleState(today: ISODate = SAMPLE_TODAY): MoneyState {
  return {
    today,
    balance: 1_35_000,
    minimumBalance: 25_000,
    recurring: [],
    dated: [
      { id: "advance", name: "Supplier advance", direction: "out", amount: 40_000, date: BUSINESS_ADVANCE_DATE },
      { id: "payroll", name: "Payroll", direction: "out", amount: 85_000, date: BUSINESS_PAYROLL_DATE },
      { id: "order-204", name: "Order 204", direction: "in", amount: 1_20_000, date: BUSINESS_ORDER_DATE, held: true },
    ],
    habits: [],
    reserve: { target: 0, saved: 0 },
    goals: [],
    monthlySaving: 0,
    savingDay: 1,
  };
}
