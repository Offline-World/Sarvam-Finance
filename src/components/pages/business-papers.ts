import type { BusinessPaperReading, PayoutStatementReading } from "@/documents/kinds/reading-types";
import { attachConfirmedPaperToOrders, findMatchingOrder, wrongInvoice } from "@/documents/kinds/match-order";
import { laterBy, sampleDeliveryProof, sampleInvoice, samplePurchaseOrder } from "@/documents/kinds/samples";
import type { ReadFailure } from "@/documents/read-payslip";
import { MAX_FILE_BYTES } from "@/documents/upload";
import type { TextKey } from "@/i18n";
import { isHeld, missingPapers, syncHeldPayments, withPaperStatus, type Order, type OrderPaperKind } from "@/lib/money/orders";
import { weeksOn } from "@/lib/money/samples";
import { fitToSend } from "../app/payslip";
import { getApp, newId, update, type AppState, type BusinessField, type BusinessPaper } from "../app/store";
import type { AppView } from "../app/use-app";
import { paperNames } from "../dispatch/order";

export const businessFields: Record<OrderPaperKind, readonly BusinessField[]> = {
  purchase_order: ["orderNumber", "buyer", "date", "total", "daysToPay"],
  invoice: ["orderNumber", "invoiceNumber", "buyer", "date", "dueDate", "total"],
  delivery_proof: ["orderNumber", "invoiceNumber", "receivedOn"],
};

export const fieldNames: Record<BusinessField, TextKey> = {
  orderNumber: "bizOrderNumber",
  invoiceNumber: "bizInvoiceNumber",
  buyer: "bizBuyer",
  date: "bizDate",
  dueDate: "bizDueDate",
  receivedOn: "bizReceivedOn",
  total: "bizTotal",
  daysToPay: "bizDaysToPay",
};

/** A paper to check, with whatever could be read from it. */
export function businessPaper(kind: OrderPaperKind, title: string, reading?: BusinessPaperReading): BusinessPaper {
  const values = { ...reading } as Partial<Record<BusinessField, string | number | null>>;
  return {
    id: newId(),
    title,
    sample: false,
    kind,
    status: "needs_review",
    fields: Object.fromEntries(
      businessFields[kind].flatMap((name) => (values[name] == null ? [] : [[name, String(values[name])]])),
    ),
    signedRead: reading?.kind === "delivery_proof" ? reading.signed : undefined,
    read: reading !== undefined,
    unsure: reading?.unsure,
  };
}

const samples: Record<OrderPaperKind, () => BusinessPaperReading> = {
  purchase_order: samplePurchaseOrder,
  invoice: sampleInvoice,
  delivery_proof: sampleDeliveryProof,
};

export const sampleBusinessPaper = (kind: OrderPaperKind, title: string): BusinessPaper => ({
  ...businessPaper(kind, title, laterBy(weeksOn(getApp().core.today), samples[kind]())),
  sample: true,
  read: false,
});

/** The paper as the order matching takes it. Null while nobody has said whether a delivery proof is signed. */
function readingOf({ kind, fields, signed }: BusinessPaper): BusinessPaperReading | null {
  const text = (name: BusinessField) => fields[name] ?? null;
  const number = (name: BusinessField) => (fields[name] ? Number(fields[name]) : null);
  const orderNumber = text("orderNumber");
  if (kind === "purchase_order")
    return { kind, orderNumber, buyer: text("buyer"), date: text("date"), total: number("total"), daysToPay: number("daysToPay"), unsure: [] };
  const invoiceNumber = text("invoiceNumber");
  if (kind === "invoice")
    return { kind, invoiceNumber, orderNumber, buyer: text("buyer"), date: text("date"), dueDate: text("dueDate"), total: number("total"), unsure: [] };
  return signed === undefined ? null : { kind, orderNumber, invoiceNumber, receivedOn: text("receivedOn"), signed, unsure: [] };
}

/** Orders with a payment in these numbers. Someone's own numbers can still carry the sample's order, which has none. */
const payable = ({ orders, core }: AppState) =>
  orders.filter(({ paymentId }) => core.dated?.some(({ id }) => id === paymentId));

const orderUsing = (app: AppState, id: string) =>
  payable(app).find(({ papers }) => papers.some(({ paperId }) => paperId === id));

/** The invoice number on each confirmed invoice, by paper. */
const invoiceNumbers = ({ businessPapers }: AppState): Record<string, string> =>
  Object.fromEntries(businessPapers.flatMap(({ id, kind, status, fields }) =>
    kind === "invoice" && status === "ready" && fields.invoiceNumber ? [[id, fields.invoiceNumber]] : []));

function orderFor(app: AppState, paper: BusinessPaper): Order | null {
  const reading = readingOf(paper);
  return reading && findMatchingOrder(reading, payable(app), invoiceNumbers(app));
}

function setOrders(draft: AppState, changed: Order[]) {
  draft.orders = draft.orders.map((order) => changed.find(({ id }) => id === order.id) ?? order);
  draft.core = syncHeldPayments(draft.core, draft.orders);
}

function attach(draft: AppState, paper: BusinessPaper) {
  const reading = readingOf(paper);
  if (reading) setOrders(draft, attachConfirmedPaperToOrders(reading, paper.id, payable(draft), invoiceNumbers(draft)).orders);
}

/** The order that used this paper waits for one again, unless another confirmed paper of the same kind can stand in. */
function detach(draft: AppState, { id, kind }: BusinessPaper) {
  const order = orderUsing(draft, id);
  if (!order) return;
  setOrders(draft, [withPaperStatus(order, kind, "missing")]);
  const other = draft.businessPapers.find(
    (paper) =>
      paper.id !== id &&
      paper.kind === kind &&
      paper.status === "ready" &&
      paper.signed !== false &&
      orderFor(draft, paper)?.id === order.id,
  );
  if (other) attach(draft, other);
}

/** What a confirmed paper does for its order now. It is worked out each time, because Dispatch can change it too. */
export function resultOf(app: AppState, paper: BusinessPaper, t: AppView["t"]): string {
  const reading = readingOf(paper);
  const wrong = reading && wrongInvoice(reading, payable(app), invoiceNumbers(app));
  if (wrong) return t("bizWrongInvoice", { a: wrong.said, n: wrong.order.id, b: wrong.known });
  const match = orderFor(app, paper);
  if (paper.kind === "delivery_proof" && !paper.signed)
    return match && isHeld(match) ? `${t("bizUnsigned")} ${t("bizStaysHeld", { n: match.id })}` : t("bizUnsigned");
  const order = orderUsing(app, paper.id);
  if (!order) return match ? t("bizNotUsed", { n: match.id }) : t("bizNoMatch");
  if (isHeld(order))
    return t("bizStillHeld", { n: order.id, p: missingPapers(order).map(({ kind }) => t(paperNames[kind])).join(", ") });
  const held = app.core.dated?.some(({ id, held }) => id === order.paymentId && held);
  return t(held ? "bizComplete" : "bizReleased", { n: order.id });
}

/** Paper, order and payment change together, so one Undo brings all three back. */
function changePaper(
  id: string,
  change: (draft: AppState, paper: BusinessPaper) => void,
  message: (before: AppState, after: AppState) => string | undefined,
) {
  const before = getApp();
  const after = structuredClone(before);
  const paper = after.businessPapers.find((item) => item.id === id);
  if (!paper) return;
  change(after, paper);
  update((draft) => void Object.assign(draft, after), message(before, after));
}

/** The order that lost this paper and is on hold because of it. */
const heldNow = (before: AppState, after: AppState, id: string) => {
  const order = orderUsing(before, id);
  return after.orders.find((item) => item.id === order?.id && isHeld(item))?.id;
};

export type Checked = Pick<BusinessPaper, "fields" | "signed">;

/** From here on the paper counts. */
export function confirmBusinessPaper(id: string, checked: Checked, t: AppView["t"]) {
  changePaper(
    id,
    (draft, paper) => {
      if (paper.kind === "delivery_proof" && checked.signed === undefined)
        throw new Error("Nobody has said whether this delivery proof is signed");
      detach(draft, paper);
      Object.assign(paper, checked, { status: "ready", unsure: undefined });
      attach(draft, paper);
    },
    (_, after) => resultOf(after, after.businessPapers.find((paper) => paper.id === id)!, t),
  );
}

/** Back to checking. Its numbers may be wrong, so its order stops relying on it until it is confirmed again. */
export function changeBusinessPaper(id: string, t: AppView["t"]) {
  changePaper(
    id,
    (draft, paper) => {
      detach(draft, paper);
      paper.status = "needs_review";
    },
    (before, after) => {
      const n = heldNow(before, after, id);
      return n && t("bizChangeHeld", { n });
    },
  );
}

export function deleteBusinessPaper(id: string, t: AppView["t"]) {
  changePaper(
    id,
    (draft, paper) => {
      detach(draft, paper);
      draft.businessPapers = draft.businessPapers.filter((item) => item !== paper);
    },
    (before, after) => {
      const n = heldNow(before, after, id);
      return n ? t("bizDeletedHeld", { n }) : t("paperDeleted");
    },
  );
}

/** Send one business paper or payout statement to be read. Gives the reading, or why it couldn't be read. */
export async function readBusinessFile<K extends OrderPaperKind | "payout_statement">(
  file: File,
  kind: K,
  signal: AbortSignal,
): Promise<Extract<BusinessPaperReading | PayoutStatementReading, { kind: K }> | ReadFailure | "offline"> {
  const sent = await fitToSend(file).catch(() => null);
  if (!sent) return "unreadable";
  if (sent.size > MAX_FILE_BYTES) return "too_large";
  const form = new FormData();
  form.set("kind", kind);
  // The real name can hold a person's name, and the server doesn't need it.
  form.set("file", sent, "paper");
  const response = await fetch("/api/documents/business", { method: "POST", body: form, signal }).catch((error) => {
    if (signal.aborted) throw error;
    return null;
  });
  if (!response) return "offline";
  const body = await response.json().catch(() => null);
  if (response.ok && body) return body as Extract<BusinessPaperReading | PayoutStatementReading, { kind: K }>;
  return (body as { code?: ReadFailure } | null)?.code ?? "failed";
}
