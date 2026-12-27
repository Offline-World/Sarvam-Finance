import type { ISODate } from "../../lib/money/dates";

export interface DeliveryProofReading {
  kind: "delivery_proof";
  orderNumber: string | null;
  invoiceNumber: string | null;
  receivedOn: ISODate | null;
  signed: boolean | null;
  unsure: ("orderNumber" | "invoiceNumber" | "receivedOn" | "signed")[];
}

export interface InvoiceReading {
  kind: "invoice";
  invoiceNumber: string | null;
  orderNumber: string | null;
  buyer: string | null;
  date: ISODate | null;
  dueDate: ISODate | null;
  total: number | null;
  unsure: ("invoiceNumber" | "orderNumber" | "buyer" | "date" | "dueDate" | "total")[];
}

export interface PurchaseOrderReading {
  kind: "purchase_order";
  orderNumber: string | null;
  buyer: string | null;
  date: ISODate | null;
  total: number | null;
  daysToPay: number | null;
  unsure: ("orderNumber" | "buyer" | "date" | "total" | "daysToPay")[];
}

export type PayoutField =
  | "platform"
  | "weekStart"
  | "weekEnd"
  | "grossEarnings"
  | "incentives"
  | "deductions"
  | "netPayout"
  | "payoutDate";

/** A delivery platform's earnings statement for one week. */
export interface PayoutStatementReading {
  kind: "payout_statement";
  platform: string | null;
  weekStart: ISODate | null;
  weekEnd: ISODate | null;
  grossEarnings: number | null;
  /** Incentives and tips. */
  incentives: number | null;
  deductions: number | null;
  netPayout: number | null;
  payoutDate: ISODate | null;
  unsure: PayoutField[];
}

export type BusinessPaperReading =
  | DeliveryProofReading
  | InvoiceReading
  | PurchaseOrderReading;
