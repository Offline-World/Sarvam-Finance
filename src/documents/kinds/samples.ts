import type {
  DeliveryProofReading,
  InvoiceReading,
  PurchaseOrderReading,
} from "./reading-types";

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
