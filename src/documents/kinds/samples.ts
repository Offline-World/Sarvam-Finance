import { addDays } from "../../lib/money/dates";
import { SLOW_WEEK_PAYOUT } from "../../lib/money/samples/delivery";
import type {
  DeliveryProofReading,
  InvoiceReading,
  PayoutStatementReading,
  PurchaseOrderReading,
} from "./reading-types";

/** The same paper with every date on it this many days later, for a sample that has moved to the real day. */
export function laterBy<T extends object>(days: number, reading: T): T {
  return Object.fromEntries(Object.entries(reading).map(([name, value]) =>
    [name, typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? addDays(value, days) : value])) as T;
}

/** Browser-safe sample business papers for Order 204 (no server-only imports; all data is made up). */
export function sampleDeliveryProof(): DeliveryProofReading {
  return {
    kind: "delivery_proof",
    orderNumber: "204",
    invoiceNumber: "INV-204",
    receivedOn: "2027-01-06",
    signed: true,
    unsure: [],
  };
}

export function sampleInvoice(): InvoiceReading {
  return {
    kind: "invoice",
    invoiceNumber: "INV-204",
    orderNumber: "204",
    buyer: "Sample Stores",
    date: "2026-12-26",
    dueDate: "2027-01-11",
    total: 1_20_000,
    unsure: [],
  };
}

export function samplePurchaseOrder(): PurchaseOrderReading {
  return {
    kind: "purchase_order",
    orderNumber: "204",
    buyer: "Sample Stores",
    date: "2026-12-20",
    total: 1_20_000,
    daysToPay: 22,
    unsure: [],
  };
}

/** A made-up statement for the week of the rider sample's first payout, in which work was slow. */
export function samplePayoutStatement(): PayoutStatementReading {
  return {
    kind: "payout_statement",
    platform: "Sample Delivery Company",
    weekStart: "2026-12-22",
    weekEnd: "2026-12-28",
    grossEarnings: 3_600,
    incentives: 450,
    deductions: 350,
    netPayout: SLOW_WEEK_PAYOUT,
    payoutDate: "2026-12-28",
    unsure: [],
  };
}
