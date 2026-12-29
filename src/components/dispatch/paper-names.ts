import type { TextKey } from "@/i18n";
import type { OrderPaperKind } from "@/lib/money/orders";

export const paperNames: Record<OrderPaperKind, TextKey> = {
  purchase_order: "paperPurchaseOrder",
  invoice: "paperInvoice",
  delivery_proof: "paperDeliveryProof",
};
