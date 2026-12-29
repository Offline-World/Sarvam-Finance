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

type InvoiceNumbers = Readonly<Record<string, string>>;

/** The order's invoice number: from the invoice someone attached, or else the one the order came with. */
function invoiceOf(order: Order, numbers?: InvoiceNumbers): string | undefined {
  const paperId = order.papers.find(({ kind }) => kind === "invoice")?.paperId;
  return paperId ? numbers?.[paperId] : order.invoiceNumber;
}

/** The order a paper names, when the paper also names an invoice that isn't that order's. */
export function wrongInvoice(reading: BusinessPaperReading, orders: Order[], numbers?: InvoiceNumbers): { order: Order; said: string; known: string } | null {
  if (reading.kind === "purchase_order") return null;
  const said = reading.invoiceNumber?.trim();
  const orderRef = normalizeOrderRef(reading.orderNumber);
  if (!said || !orderRef) return null;
  const order = orders.find(({ id }) => normalizeOrderRef(id) === orderRef);
  const known = order && invoiceOf(order, numbers);
  return known && normalizeOrderRef(known) !== normalizeOrderRef(said) ? { order, said, known } : null;
}

/**
 * Matches a confirmed business paper to an existing order by `orderNumber`,
 * or (for a delivery proof) by `invoiceNumber` against the order's invoice
 * (`invoiceNumbersByPaperId[paper.paperId]` or `paper.paperId` as fallback).
 * Returns `null` if no unambiguous match is found, or if its order and invoice numbers belong to different orders.
 */
export function findMatchingOrder(
  reading: BusinessPaperReading,
  orders: Order[],
  invoiceNumbersByPaperId?: Readonly<Record<string, string>>,
): Order | null {
  const orderRef = normalizeOrderRef(reading.orderNumber);
  if (orderRef) {
    const byOrder = orders.filter((order) => normalizeOrderRef(order.id) === orderRef);
    if (byOrder.length === 1) return wrongInvoice(reading, byOrder, invoiceNumbersByPaperId) ? null : byOrder[0];
    // An order nobody knows can't be found by its invoice instead.
    if (reading.kind === "delivery_proof" && reading.invoiceNumber && byOrder.length === 0) return null;
    if (byOrder.length > 1) return null;
  }

  if (reading.kind === "delivery_proof") {
    const invRef = normalizeOrderRef(reading.invoiceNumber);
    if (invRef) {
      const byInvoice = orders.filter((order) =>
        order.papers.some((paper) => {
          if (paper.kind !== "invoice") return false;
          if (!paper.paperId) return order.invoiceNumber !== undefined && normalizeOrderRef(order.invoiceNumber) === invRef;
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
