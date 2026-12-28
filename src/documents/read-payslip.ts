import "server-only";
import { PDFDocument } from "pdf-lib";
import { readingCost, reserve } from "../agent/live";
import { counted } from "../status/usage";
import { inspectDocumentBytes } from "./hash";
import { mapPayslipExtract, mapTaxReturnExtract, type RawExtractPayload } from "./map-extraction";
import { figuresFrom, type Figure, type TaxFigure } from "./payslip-figures";
import { extractDocumentWithSarvam, SarvamDocError } from "./sarvam-doc";
import { PAPER_EXTRACT_INSTRUCTIONS, PAPER_EXTRACT_SCHEMA } from "./schemas";
import type { PayslipExtraction } from "./types";
import { CONFIDENCE_REVIEW_THRESHOLD } from "./validate";

/** Each page costs money, and a payslip or ITR-V is one or two. */
export const MAX_PAGES = 3;

export type ReadFailure = "unsupported_type" | "too_large" | "password_protected" | "unreadable" | "too_many_pages" | "not_payslip" | "failed" | "unavailable";
export class ReadError extends Error {
  constructor(readonly code: ReadFailure, options?: ErrorOptions) {
    super(`The paper couldn't be read: ${code}`, options);
    this.name = "ReadError";
  }
}

/** What was read, for the person to check. Nothing here has been confirmed yet. */
export interface PayslipReading {
  kind: "payslip" | "tax";
  figures: Partial<Record<Figure, number>>;
  paidOn: string | null;
  month: string | null;
  /** The financial year of a tax return: "2025-26". */
  year: string | null;
  /** Figures the reader was least sure of. */
  unsure: (Figure | "paidOn")[];
}

export async function readPayslip(bytes: Uint8Array, mimeType: string, signal?: AbortSignal): Promise<PayslipReading> {
  const file = inspectDocumentBytes(bytes, mimeType);
  if (!file.ok) throw new ReadError(file.reason);
  const pages = file.mimeType === "application/pdf" ? await countPages(bytes) : 1;
  if (pages > MAX_PAGES) throw new ReadError("too_many_pages");

  const settle = await reserve(readingCost(pages));
  const startedAt = performance.now();
  try {
    const { results } = await counted("document", () => extractDocumentWithSarvam({
      bytes, mimeType: file.mimeType, language: "en",
      // The real name can hold the person's name, and Sarvam doesn't need it.
      fileName: file.mimeType === "application/pdf" ? "paper.pdf" : `paper.${file.mimeType.split("/")[1]}`,
      schema: PAPER_EXTRACT_SCHEMA, instructions: PAPER_EXTRACT_INSTRUCTIONS, signal,
    }));
    const { usage, ...payload } = results as RawExtractPayload & { usage?: { pages_succeeded?: number } };
    if (typeof usage?.pages_succeeded === "number") await settle(readingCost(usage.pages_succeeded));
    console.info("Sarvam read a paper", { kind: payload.result?.documentKind, pages, usage, durationMs: Math.round(performance.now() - startedAt) });
    return toReading(payload);
  } catch (error) {
    // Sarvam refused the request, so no page was read. After any other failure the cost stays counted.
    if (error instanceof SarvamDocError && error.statusCode && error.statusCode < 500) await settle(0);
    throw error;
  }
}

async function countPages(bytes: Uint8Array): Promise<number> {
  try {
    return (await PDFDocument.load(bytes, { updateMetadata: false })).getPageCount();
  } catch (cause) {
    throw new ReadError("unreadable", { cause });
  }
}

function toReading(payload: RawExtractPayload): PayslipReading {
  const slip = mapPayslipExtract(payload);
  const hasPay = [slip.netPay, slip.grossPay].some(({ value }) => value !== null) || slip.earnings.some(({ code }) => code === "basic");
  const hasTax = Object.keys(mapTaxReturnExtract(payload).figures).length > 0;
  // The reader's own label decides. Without one, the figures it found do.
  if (hasTax && (payload.result?.documentKind === "tax_return" || !hasPay)) return fromTaxReturn(payload);
  if (hasPay) return fromPayslip(slip);
  throw new ReadError("not_payslip");
}

function fromTaxReturn(payload: RawExtractPayload): PayslipReading {
  const { year, figures: read } = mapTaxReturnExtract(payload);
  const names = Object.keys(read) as TaxFigure[];
  return {
    kind: "tax",
    figures: Object.fromEntries(names.map((name) => [name, read[name]!.value])),
    paidOn: null,
    month: null,
    year,
    unsure: names.filter((name) => read[name]!.confidence < CONFIDENCE_REVIEW_THRESHOLD),
  };
}

function fromPayslip(slip: PayslipExtraction): PayslipReading {
  const figures = figuresFrom(slip);
  const unsure = (Object.keys(figures) as Figure[]).filter((name) => {
    const fields = name === "netPay" || name === "grossPay" || name === "totalDeductions"
      ? [slip[name]]
      : [...slip.earnings, ...slip.deductions].filter(({ code }) => code === name).map(({ amount }) => amount);
    return fields.some(({ confidence }) => confidence < CONFIDENCE_REVIEW_THRESHOLD);
  });
  const paidOnUnsure = slip.payDate.value !== null && slip.payDate.confidence < CONFIDENCE_REVIEW_THRESHOLD;
  return {
    kind: "payslip",
    figures,
    paidOn: slip.payDate.value,
    month: slip.payPeriodStart.value?.slice(0, 7) ?? null,
    year: null,
    unsure: paidOnUnsure ? [...unsure, "paidOn"] : unsure,
  };
}
