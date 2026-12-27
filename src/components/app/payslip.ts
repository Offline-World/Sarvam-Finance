import type { TextKey } from "@/i18n";
import { SAMPLE_TITLE, samplePayslipExtraction } from "@/documents/fake";
import { figuresFrom, TAX_FIGURES, type ConfirmedPayslip, type Figure } from "@/documents/payslip-figures";
import type { PayslipReading, ReadFailure } from "@/documents/read-payslip";
import { MAX_FILE_BYTES, MAX_PAYSLIPS } from "@/documents/upload";
import { newId, type AppState, type Paper, type PaperField } from "./store";

export const paperNames: Record<PaperField, TextKey> = {
  net: "fieldNet",
  paidOn: "fieldPaidOn",
  gross: "fieldGross",
  basic: "fieldBasic",
  hra: "fieldHra",
  deductions: "fieldDeductions",
  epf: "fieldEpf",
  tax: "fieldTax",
  tds: "fieldTds",
  yearSalary: "fieldYearSalary",
  otherIncome: "fieldOtherIncome",
  taxableIncome: "fieldTaxable",
  taxTotal: "fieldTaxTotal",
  taxPaid: "fieldTaxPaid",
  refund: "fieldRefund",
};

/** The agent's name for each figure, and the name used on screen. */
const onScreen: Record<Figure, PaperField> = {
  netPay: "net",
  grossPay: "gross",
  totalDeductions: "deductions",
  basic: "basic",
  hra: "hra",
  epf_employee: "epf",
  professional_tax: "tax",
  tds: "tds",
  yearSalary: "yearSalary",
  otherIncome: "otherIncome",
  taxableIncome: "taxableIncome",
  taxTotal: "taxTotal",
  taxPaid: "taxPaid",
  refund: "refund",
};
const figures = Object.entries(onScreen) as [Figure, PaperField][];

export const paperField = (figure: string | undefined): PaperField | undefined => onScreen[figure as Figure];

/** Figures as the text boxes hold them. */
function toFields(values: ConfirmedPayslip["figures"], paidOn: string | null): Paper["fields"] {
  const fields: Paper["fields"] = paidOn ? { paidOn } : {};
  for (const [figure, name] of figures) if (values[figure] !== undefined) fields[name] = String(values[figure]);
  return fields;
}

/** The made-up payslip, so Papers and Ask always show the same numbers. */
export function samplePaper(): Paper {
  const slip = samplePayslipExtraction();
  return {
    id: newId(),
    title: SAMPLE_TITLE,
    sample: true,
    status: "needs_review",
    fields: toFields(figuresFrom(slip), slip.payDate.value),
    month: slip.payPeriodStart.value?.slice(0, 7),
    checked: false,
  };
}

/** A person's own payslip or tax return, with whatever could be read from it. */
export function ownPaper(title: string, reading?: PayslipReading): Paper {
  return {
    id: newId(),
    title,
    sample: false,
    kind: reading?.kind === "tax" ? "tax" : undefined,
    status: "needs_review",
    fields: reading ? toFields(reading.figures, reading.paidOn) : {},
    month: reading?.month ?? undefined,
    year: reading?.year ?? undefined,
    read: reading !== undefined,
    unsure: reading?.unsure.map((name) => (name === "paidOn" ? name : onScreen[name])),
    checked: true,
  };
}

const ready = (app: AppState) => app.papers.filter((paper) => paper.status === "ready");

/** The newest paper the person has confirmed. */
export function confirmedPaper(app: AppState): Paper | undefined {
  return ready(app)[0];
}

/** The newest confirmed paper with the figure, for the month or tax year asked about. The server picks the same way. */
export function paperWith(app: AppState, field: PaperField, asked: { month?: string; year?: string }): Paper | undefined {
  const isTax = TAX_FIGURES.some((name) => name === field);
  return ready(app).find(
    ({ fields, month, year }) =>
      fields[field] && (isTax ? !asked.year || year === asked.year : !asked.month || month?.endsWith(asked.month)),
  );
}

/** Every confirmed paper, as the agent reads it. */
export function confirmedPayslips(app: AppState): ConfirmedPayslip[] {
  return ready(app).slice(0, MAX_PAYSLIPS).map(({ id, title, month, year, fields }) => ({
    id,
    title,
    month,
    year,
    figures: Object.fromEntries(figures.flatMap(([figure, name]) => (fields[name] ? [[figure, Number(fields[name])]] : []))),
  }));
}

/** Totals that don't add up, allowing for rounding. A tax refund is rounded to the nearest ten rupees. */
export function sumsDiffer(fields: Paper["fields"], kind: Paper["kind"]): boolean {
  const number = (name: PaperField) => (fields[name] ? Number(fields[name]) : NaN);
  if (kind === "tax") return Math.abs(Math.max(0, number("taxPaid") - number("taxTotal")) - number("refund")) > 10;
  return Math.abs(number("gross") - number("deductions") - number("net")) > 1;
}

const MAX_SIDE = 2400;

/** Phone photos are often too big to send, so those are made smaller first. */
export async function fitToSend(file: File): Promise<Blob> {
  if (file.size <= MAX_FILE_BYTES || !file.type.startsWith("image/")) return file;
  const image = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = new OffscreenCanvas(Math.round(image.width * scale), Math.round(image.height * scale));
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 });
}

/** Send one paper to be read. Gives the reading, or why it couldn't be read. */
export async function readPayslipFile(file: File, signal: AbortSignal): Promise<PayslipReading | ReadFailure | "offline"> {
  const form = new FormData();
  const sent = await fitToSend(file).catch(() => null);
  if (!sent) return "unreadable";
  if (sent.size > MAX_FILE_BYTES) return "too_large";
  form.set("file", sent, "paper");
  const response = await fetch("/api/documents/payslip", { method: "POST", body: form, signal }).catch((error) => {
    if (signal.aborted) throw error;
    return null;
  });
  if (!response) return "offline";
  const body = await response.json().catch(() => null);
  if (response.ok && body) return body as PayslipReading;
  return (body as { code?: ReadFailure } | null)?.code ?? "failed";
}
