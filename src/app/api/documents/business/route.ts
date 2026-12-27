import { BudgetError, liveEnabled } from "@/agent/live";
import { readDeliveryProof, readInvoice, readPayoutStatement, readPurchaseOrder } from "@/documents/kinds";
import type { BusinessPaperReading, PayoutStatementReading } from "@/documents/kinds/reading-types";
import { ReadError, type ReadFailure } from "@/documents/read-payslip";
import { MAX_FILE_BYTES } from "@/documents/upload";
import { ORDER_PAPER_KINDS, type OrderPaperKind } from "@/lib/money/orders";

/** Sarvam reads a page in the background, so this waits for it. */
export const maxDuration = 120;

const STATUS: Partial<Record<ReadFailure, number>> = { too_large: 413, failed: 502, unavailable: 503 };
const refuse = (code: ReadFailure) => Response.json({ code }, { status: STATUS[code] ?? 422 });

type Kind = OrderPaperKind | "payout_statement";
type Reading = BusinessPaperReading | PayoutStatementReading;
type Read = (bytes: Uint8Array, mimeType: string, signal?: AbortSignal) => Promise<Reading>;
const readers: Record<Kind, Read> = {
  purchase_order: readPurchaseOrder,
  invoice: readInvoice,
  delivery_proof: readDeliveryProof,
  payout_statement: readPayoutStatement,
};
const kindNames: readonly unknown[] = [...ORDER_PAPER_KINDS, "payout_statement"];
const isKind = (value: unknown): value is Kind => kindNames.includes(value);

/** "Not signed" alone is what a blank page gives, so it doesn't count as something read. */
const isEmpty = (reading: Reading) =>
  Object.entries(reading).every(([name, value]) => name === "kind" || name === "unsure" || value === null || value === false);

/**
 * Form data in: `file`, one paper, and `kind`, the file in the cupboard it was added to.
 * Out: BusinessPaperReading or PayoutStatementReading, or `{ code }` with an error status. The file isn't kept.
 */
export async function POST(request: Request) {
  if (!liveEnabled()) return refuse("unavailable");
  if (Number(request.headers.get("content-length")) > MAX_FILE_BYTES + 10_000) return refuse("too_large");
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const kinds = form?.getAll("kind") ?? [];
  const [kind] = kinds;
  if (!(file instanceof File) || kinds.length !== 1 || !isKind(kind)) return refuse("unreadable");
  if (file.size > MAX_FILE_BYTES) return refuse("too_large");
  try {
    const reading = await readers[kind](new Uint8Array(await file.arrayBuffer()), file.type, request.signal);
    // The payslip route's code for "nothing on this paper is what we look for".
    return isEmpty(reading) ? refuse("not_payslip") : Response.json(reading);
  } catch (error) {
    if (error instanceof ReadError) return refuse(error.code);
    if (error instanceof BudgetError) {
      console.warn("Reading stopped by the spending limit", { reason: error.message });
      return refuse("unavailable");
    }
    console.error("A business paper couldn't be read", error);
    return refuse("failed");
  }
}
