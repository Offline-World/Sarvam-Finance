import type { MoneyState } from "./types";

export const ORDER_PAPER_KINDS = ["purchase_order", "invoice", "delivery_proof"] as const;
export type OrderPaperKind = (typeof ORDER_PAPER_KINDS)[number];

export type BuyerLanguage = "en" | "hi" | "te" | "ta" | "kn" | "ml" | "mr" | "bn" | "gu" | "pa" | "or";

export interface OrderPaper {
  kind: OrderPaperKind;
  status: "have" | "missing";
  paperId?: string;
  owner: string;
}

export interface Order {
  id: string;
  paymentId: string;
  buyer: string;
  buyerLanguage: BuyerLanguage;
  /** The invoice this order was billed on, when it is known. A paper that names another one isn't for this order. */
  invoiceNumber?: string;
  papers: OrderPaper[];
}

/** An order is held when any required paper is missing. */
export function isHeld(order: Order): boolean {
  return order.papers.some((paper) => paper.status === "missing");
}

/** Whether a dated payment is held because a linked order is missing a required paper. */
export function isPaymentHeld(orders: Order[], paymentId: string): boolean {
  return orders.some((order) => order.paymentId === paymentId && isHeld(order));
}

/** Papers still missing for one order. */
export function missingPapers(order: Order): OrderPaper[] {
  return order.papers.filter((paper) => paper.status === "missing");
}

/** Returns the same order with one paper's status (and optional `paperId`) updated. */
export function withPaperStatus(
  order: Order,
  kind: OrderPaperKind,
  status: "have" | "missing",
  paperId?: string,
): Order {
  return {
    ...order,
    papers: order.papers.map((paper) => {
      if (paper.kind !== kind) return paper;
      if (status === "have") {
        return paperId !== undefined ? { ...paper, status, paperId } : { ...paper, status };
      }
      return { kind: paper.kind, status, owner: paper.owner };
    }),
  };
}

/** Updates `held` on every dated payment linked to an order; leaves unrelated payments untouched. */
export function syncHeldPayments(state: MoneyState, orders: Order[]): MoneyState {
  if (!state.dated?.length) return state;
  const linked = new Set(orders.map((order) => order.paymentId));
  return {
    ...state,
    dated: state.dated.map((item) =>
      linked.has(item.id) ? { ...item, held: isPaymentHeld(orders, item.id) } : item,
    ),
  };
}

/** Made-up Order 204 for the Friday Dispatch sample (all names and IDs are dummy). */
export function sampleOrders(): Order[] {
  return [
    {
      id: "204",
      paymentId: "order-204",
      buyer: "Sample Stores",
      buyerLanguage: "te",
      invoiceNumber: "INV-204",
      papers: [
        { kind: "purchase_order", status: "have", owner: "Sample Stores" },
        { kind: "invoice", status: "have", owner: "The shop" },
        { kind: "delivery_proof", status: "missing", owner: "Delivery partner" },
      ],
    },
  ];
}
