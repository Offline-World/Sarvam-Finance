import { describe, expect, it } from "vitest";
import { checkDay } from "./dispatch";
import { forecast } from "./forecast";
import {
  isHeld,
  isPaymentHeld,
  missingPapers,
  sampleOrders,
  syncHeldPayments,
  withPaperStatus,
} from "./orders";
import { SAMPLE_TODAY } from "./sample";
import { BUSINESS_PAYROLL_DATE, businessSampleState } from "./samples";

describe("orders", () => {
  it("holds order 204 while delivery proof is missing and releases it once received", () => {
    const [order] = sampleOrders();
    expect(isHeld(order)).toBe(true);
    expect(isPaymentHeld([order], "order-204")).toBe(true);
    expect(isPaymentHeld([order], "other-payment")).toBe(false);
    expect(missingPapers(order).map(({ kind }) => kind)).toEqual(["delivery_proof"]);

    const received = withPaperStatus(order, "delivery_proof", "have", "sample-pod-204");
    expect(isHeld(received)).toBe(false);
    expect(isPaymentHeld([received], "order-204")).toBe(false);
    expect(missingPapers(received)).toEqual([]);

    const reverted = withPaperStatus(received, "delivery_proof", "missing");
    expect(isHeld(reverted)).toBe(true);
    expect(reverted.papers.find((p) => p.kind === "delivery_proof")?.paperId).toBeUndefined();
  });

  it("syncs held state onto dated payments without altering unrelated rows", () => {
    const shop = businessSampleState(SAMPLE_TODAY);
    const [order] = sampleOrders();
    const received = withPaperStatus(order, "delivery_proof", "have", "sample-pod-204");

    const heldState = syncHeldPayments(shop, [order]);
    expect(heldState.dated?.find((item) => item.id === "order-204")?.held).toBe(true);
    expect(heldState.dated?.find((item) => item.id === "advance")?.held).toBeUndefined();
    expect(checkDay(heldState, BUSINESS_PAYROLL_DATE)).toEqual({
      date: BUSINESS_PAYROLL_DATE,
      left: 10_000,
      short: 15_000,
    });

    const releasedState = syncHeldPayments(shop, [received]);
    expect(releasedState.dated?.find((item) => item.id === "order-204")?.held).toBe(false);
    expect(forecast(releasedState, { through: "2027-01-11" }).at(-1)?.balance).toBe(1_30_000);
  });
});
