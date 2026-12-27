import "server-only";
import { PDFDocument } from "pdf-lib";
import { readingCost, reserve } from "../../agent/live";
import type { ISODate } from "../../lib/money/dates";
import type { OrderPaperKind } from "../../lib/money/orders";
import { inspectDocumentBytes } from "../hash";
import type { RawAnnotationLeaf, RawExtractPayload } from "../map-extraction";
import { parseISODate, parseMoney } from "../normalize";
import { ReadError } from "../read-payslip";
import { redactPiiText } from "../redact";
import { extractDocumentWithSarvam, SarvamDocError } from "../sarvam-doc";
import { CONFIDENCE_REVIEW_THRESHOLD } from "../validate";

/** Same limit as payslips/ITR-V: each page costs credit. */
export const MAX_BUSINESS_PAPER_PAGES = 3;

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

export type BusinessPaperReading =
  | DeliveryProofReading
  | InvoiceReading
  | PurchaseOrderReading;

export interface BusinessPaperConfig<R extends BusinessPaperReading> {
  kind: OrderPaperKind;
  schema: Record<string, unknown>;
  instructions: string;
  map: (payload: RawExtractPayload) => R;
}

export function readConfidence(annotation: unknown): number {
  if (!annotation || typeof annotation !== "object") return 0;
  const leaf = annotation as RawAnnotationLeaf;
  return typeof leaf.confidence === "number" ? leaf.confidence : 0;
}

export function readString(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const clean = redactPiiText(raw.trim());
  return clean || null;
}

export function readDate(raw: unknown): ISODate | null {
  return typeof raw === "string" ? parseISODate(raw) : null;
}

export function readAmount(raw: unknown): number | null {
  const value = parseMoney(raw as string | number | null | undefined);
  return value !== null && Number.isFinite(value) && value >= 0 ? value : null;
}

export function readInteger(raw: unknown): number | null {
  const value = readAmount(raw);
  return value !== null && Number.isInteger(value) ? value : null;
}

export function readBoolean(raw: unknown): boolean | null {
  return typeof raw === "boolean" ? raw : null;
}

export function isUnsure(value: unknown, annotation: unknown): boolean {
  return value !== null && readConfidence(annotation) < CONFIDENCE_REVIEW_THRESHOLD;
}

async function countPdfPages(bytes: Uint8Array): Promise<number> {
  try {
    return (await PDFDocument.load(bytes, { updateMetadata: false })).getPageCount();
  } catch (cause) {
    throw new ReadError("unreadable", { cause });
  }
}

/**
 * Shared server-only reader for Business papers (delivery proof, invoice, purchase order).
 * Mirrors `readPayslip`: validates MIME/magic/encryption, enforces MAX_PAGES = 3,
 * reserves cost before calling Sarvam, hides the real filename, and settles 0 on refusal.
 */
export async function readBusinessPaper<R extends BusinessPaperReading>(
  bytes: Uint8Array,
  mimeType: string,
  config: BusinessPaperConfig<R>,
  signal?: AbortSignal,
): Promise<R> {
  const file = inspectDocumentBytes(bytes, mimeType);
  if (!file.ok) throw new ReadError(file.reason);

  const pages = file.mimeType === "application/pdf" ? await countPdfPages(bytes) : 1;
  if (pages > MAX_BUSINESS_PAPER_PAGES) throw new ReadError("too_many_pages");

  const settle = await reserve(readingCost(pages));
  const startedAt = performance.now();
  try {
    const { results } = await extractDocumentWithSarvam({
      bytes,
      mimeType: file.mimeType,
      language: "en",
      fileName: file.mimeType === "application/pdf" ? "paper.pdf" : `paper.${file.mimeType.split("/")[1]}`,
      schema: config.schema,
      instructions: config.instructions,
      signal,
    });
    const { usage, ...payload } = results as RawExtractPayload & { usage?: { pages_succeeded?: number } };
    if (typeof usage?.pages_succeeded === "number") await settle(readingCost(usage.pages_succeeded));
    console.info("Sarvam read a business paper", {
      kind: config.kind,
      pages,
      usage,
      durationMs: Math.round(performance.now() - startedAt),
    });
    return config.map(payload);
  } catch (error) {
    if (error instanceof SarvamDocError && error.statusCode && error.statusCode < 500) await settle(0);
    throw error;
  }
}
