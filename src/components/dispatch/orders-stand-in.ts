import type { Language } from "@/i18n/languages";

/**
 * STAND-IN for Goutham's src/lib/money/orders.ts, which decides what is held.
 * Only store.ts imports this file, so replacing it means changing that one import and deleting this.
 */
export type OrderPaperKind = "purchase_order" | "invoice" | "delivery_proof";

export interface OrderPaper {
  kind: OrderPaperKind;
  status: "have" | "missing";
  /** The paper in Papers it was read from. */
  paperId?: string;
  /** Who has it, or should send it. */
  owner: string;
}

export interface Order {
  id: string;
  /** The dated payment that waits for this order's papers. */
  paymentId: string;
  buyer: string;
  buyerLanguage: Language;
  papers: OrderPaper[];
}

/** The buyer pays only when every paper is there. */
export const isHeld = (order: Order): boolean => order.papers.some(({ status }) => status === "missing");

/** Made up, like the rest of the business sample. */
export const sampleOrders = (): Order[] => [
  {
    id: "204",
    paymentId: "order-204",
    buyer: "Sample Stores",
    buyerLanguage: "te",
    papers: [
      { kind: "purchase_order", status: "have", owner: "Sample Stores" },
      { kind: "invoice", status: "have", owner: "The shop" },
      { kind: "delivery_proof", status: "missing", owner: "Delivery partner" },
    ],
  },
];
