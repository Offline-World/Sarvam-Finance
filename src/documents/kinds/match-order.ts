import { isHeld, withPaperStatus, type Order } from "../../lib/money/orders";
import type { BusinessPaperReading } from "./reading-types";

/** Normalizes order/invoice refs like `"PO-204"`, `"Order #204"`, or `" 204 "` -> `"204"`. */
export function normalizeOrderRef(raw: string | null | undefined): string {
  if (!raw) return "";
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/^(?:PURCHASE\s+ORDER|ORDER|PO|INV(?:OICE)?)\s*(?:NO\.?|NUMBER|#|:|-)?\s*/i, "")
    .replace(/[^A-Z0-9]+/g, "");
  return cleaned;
}

/**
 * Matches a confirmed business paper to an existing order by `orderNumber`,
 * or (for a delivery proof) by `invoiceNumber` against the order's invoice
 * (`invoiceNumbersByPaperId[paper.paperId]` or `paper.paperId` as fallback).
 * Returns `null` if no unambiguous match is found, or if a delivery proof names another invoice than the order's.
 */
export function findMatchingOrder(
  reading: BusinessPaperReading,
  orders: Order[],
  invoiceNumbersByPaperId?: Readonly<Record<string, string>>,
): Order | null {
  const orderRef = normalizeOrderRef(reading.orderNumber);
  if (orderRef) {
    const byOrder = orders.filter((order) => normalizeOrderRef(order.id) === orderRef);
    if (byOrder.length === 1) return namesAnotherInvoice(reading, byOrder[0], invoiceNumbersByPaperId) ? null : byOrder[0];
    if (byOrder.length > 1) return null;
  }

  if (reading.kind === "delivery_proof") {
    const invRef = normalizeOrderRef(reading.invoiceNumber);
    if (invRef) {
      const byInvoice = orders.filter((order) =>
        order.papers.some((paper) => {
          if (paper.kind !== "invoice" || !paper.paperId) return false;
          const mapped = invoiceNumbersByPaperId?.[paper.paperId];
          return (
            (mapped !== undefined && normalizeOrderRef(mapped) === invRef) ||
            normalizeOrderRef(paper.paperId) === invRef
          );
        }),
      );
      if (byInvoice.length === 1) return byInvoice[0];
    }
  }

  return null;
}

/** A signed proof for one invoice says nothing about another, even with the right order number on it. */
function namesAnotherInvoice(reading: BusinessPaperReading, order: Order, invoiceNumbersByPaperId?: Readonly<Record<string, string>>): boolean {
  if (reading.kind !== "delivery_proof") return false;
  const invoice = order.papers.find(({ kind }) => kind === "invoice");
  const known = normalizeOrderRef((invoice?.paperId && invoiceNumbersByPaperId?.[invoice.paperId]) || invoice?.number);
  const named = normalizeOrderRef(reading.invoiceNumber);
  return known !== "" && named !== "" && known !== named;
}

export interface AttachPaperResult {
  orders: Order[];
  matchedOrderId: string | null;
  /** True when the matched order went from held -> released (all papers present). */
  releasedOrder: boolean;
}

/**
 * Marks the matching order's paper as `"have"` once the user confirms a reading.
 * Delivery proofs release the order ONLY when `signed === true` (`false` or `null` stays held).
 */
export function attachConfirmedPaperToOrders(
  reading: BusinessPaperReading,
  paperId: string,
  orders: Order[],
  invoiceNumbersByPaperId?: Readonly<Record<string, string>>,
): AttachPaperResult {
  if (reading.kind === "delivery_proof" && reading.signed !== true) {
    return { orders, matchedOrderId: null, releasedOrder: false };
  }
  const match = findMatchingOrder(reading, orders, invoiceNumbersByPaperId);
  if (!match) {
    return { orders, matchedOrderId: null, releasedOrder: false };
  }
  const wasHeld = isHeld(match);
  const updated = withPaperStatus(match, reading.kind, "have", paperId);
  const releasedOrder = wasHeld && !isHeld(updated);
  return {
    orders: orders.map((order) => (order.id === match.id ? updated : order)),
    matchedOrderId: match.id,
    releasedOrder,
  };
}
