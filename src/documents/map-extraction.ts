import {
  normalizeDeductionCode,
  normalizeEarningCode,
  normalizeUtilityCategory,
  parseISODate,
  parseMoney,
  parseMonthPeriod,
} from "./normalize";
import { TAX_FIGURES, yearNamed, type TaxFigure } from "./payslip-figures";
import { maskLast4, redactPiiText } from "./redact";
import {
  makeField,
  type DeductionCode,
  type DocumentExtraction,
  type EarningCode,
  type ExtractedField,
  type LineItem,
  type PayslipExtraction,
  type RentPaymentMode,
  type RentReceiptExtraction,
  type UtilityBillExtraction,
} from "./types";
import type { ISODate } from "../lib/money/dates";

/**
 * Maps raw Sarvam Extract `{ result, annotations }` payloads into strict,
 * PII-redacted, normalized `DocumentExtraction` objects.
 *
 * Always sets `confirmed: false` (`layers.md` Rule 4) and converts currency
 * strings to plain numbers and locale dates to ISO `"YYYY-MM-DD"` (Rule 1).
 */

export interface RawAnnotationSource {
  page_num?: number;
  filename?: string;
  bbox_norm?: number[];
}

export interface RawAnnotationLeaf {
  confidence?: number;
  page?: number;
  page_number?: number;
  sources?: RawAnnotationSource[];
  source_text?: string;
  text?: string;
}

export interface RawExtractPayload {
  result?: Record<string, unknown>;
  annotations?: Record<string, unknown>;
}

function readAnnotation(node: unknown): { confidence: number; page: number; sourceText: string } {
  if (!node || typeof node !== "object") {
    return { confidence: 0, page: 1, sourceText: "" };
  }
  const leaf = node as RawAnnotationLeaf;
  const confidence = typeof leaf.confidence === "number" ? leaf.confidence : 0.85;
  const firstSourcePage = leaf.sources?.[0]?.page_num;
  const page =
    typeof firstSourcePage === "number"
      ? firstSourcePage
      : typeof leaf.page === "number"
        ? leaf.page
        : typeof leaf.page_number === "number"
          ? leaf.page_number
          : 1;
  const rawSource =
    typeof leaf.source_text === "string"
      ? leaf.source_text
      : typeof leaf.text === "string"
        ? leaf.text
        : "";
  return { confidence, page, sourceText: redactPiiText(rawSource) };
}

function fieldFromString(
  raw: unknown,
  annotation: unknown,
  fallbackText?: string,
): ExtractedField<string> {
  const ann = readAnnotation(annotation);
  const value = typeof raw === "string" && raw.trim() ? redactPiiText(raw.trim()) : null;
  const source = ann.sourceText || (value ?? fallbackText ?? "");
  return makeField(value, ann.page, source, value === null ? 0 : ann.confidence, false);
}

function fieldFromMoney(raw: unknown, annotation: unknown): ExtractedField<number> {
  const ann = readAnnotation(annotation);
  const rawStr = typeof raw === "string" || typeof raw === "number" ? String(raw) : "";
  const parsed = parseMoney(raw as string | number | null | undefined);
  const source = ann.sourceText || redactPiiText(rawStr);
  return makeField(parsed, ann.page, source, parsed === null ? 0 : ann.confidence, false);
}

function fieldFromDate(raw: unknown, annotation: unknown): ExtractedField<ISODate> {
  const ann = readAnnotation(annotation);
  const rawStr = typeof raw === "string" ? raw : "";
  const parsed = parseISODate(rawStr);
  const source = ann.sourceText || redactPiiText(rawStr);
  return makeField(parsed, ann.page, source, parsed === null ? 0 : ann.confidence, false);
}

function fieldFromBool(raw: unknown, annotation: unknown): ExtractedField<boolean> {
  const ann = readAnnotation(annotation);
  const value = typeof raw === "boolean" ? raw : null;
  return makeField(value, ann.page, ann.sourceText, value === null ? 0 : ann.confidence, false);
}

function mapLineItems<Code extends string>(
  rawList: unknown,
  annList: unknown,
  classify: (label: string) => Code,
): LineItem<Code>[] {
  if (!Array.isArray(rawList)) return [];
  const annArray = Array.isArray(annList) ? annList : [];
  const out: LineItem<Code>[] = [];

  for (let i = 0; i < rawList.length; i++) {
    const row = rawList[i];
    if (!row || typeof row !== "object") continue;
    const rec = row as Record<string, unknown>;
    const rawLabel = typeof rec.label === "string" ? redactPiiText(rec.label.trim()) : "";
    if (!rawLabel) continue;

    const rowAnn =
      annArray[i] && typeof annArray[i] === "object"
        ? (annArray[i] as Record<string, unknown>)
        : {};
    const amountField = fieldFromMoney(rec.amount, rowAnn.amount);
    // Skip blank current-month rows (e.g. YTD-only incentive lines)
    if (amountField.value === null) continue;

    out.push({
      label: rawLabel,
      code: classify(rawLabel),
      amount: amountField,
    });
  }

  return out;
}

export function mapPayslipExtract(payload: RawExtractPayload): PayslipExtraction {
  const r = payload.result ?? {};
  const a = payload.annotations ?? {};

  const payPeriodRaw = typeof r.payPeriod === "string" ? r.payPeriod : "";
  const period = parseMonthPeriod(payPeriodRaw);
  const periodAnn = readAnnotation(a.payPeriod);

  const periodStart: ExtractedField<ISODate> = period
    ? makeField(period.start, periodAnn.page, periodAnn.sourceText || payPeriodRaw, periodAnn.confidence, false)
    : fieldFromDate(r.payPeriod, a.payPeriod);
  const periodEnd: ExtractedField<ISODate> = period
    ? makeField(period.end, periodAnn.page, periodAnn.sourceText || payPeriodRaw, periodAnn.confidence, false)
    : makeField<ISODate>(null, periodAnn.page, periodAnn.sourceText, 0, false);

  const out: PayslipExtraction = {
    kind: "payslip",
    employerName: fieldFromString(r.employerName, a.employerName),
    payPeriodStart: periodStart,
    payPeriodEnd: periodEnd,
    payDate: fieldFromDate(r.payDate, a.payDate),
    earnings: mapLineItems<EarningCode>(r.earnings, a.earnings, normalizeEarningCode),
    grossPay: fieldFromMoney(r.grossPay, a.grossPay),
    deductions: mapLineItems<DeductionCode>(r.deductions, a.deductions, normalizeDeductionCode),
    totalDeductions: fieldFromMoney(r.totalDeductions, a.totalDeductions),
    netPay: fieldFromMoney(r.netPay, a.netPay),
  };

  if (r.employerEpf !== undefined && r.employerEpf !== null) {
    out.employerEpf = fieldFromMoney(r.employerEpf, a.employerEpf);
  }
  if (r.paidDays !== undefined && r.paidDays !== null) {
    out.paidDays = fieldFromMoney(r.paidDays, a.paidDays);
  }
  if (r.lossOfPayDays !== undefined && r.lossOfPayDays !== null) {
    out.lossOfPayDays = fieldFromMoney(r.lossOfPayDays, a.lossOfPayDays);
  }
  if (typeof r.netPayInWords === "string" && r.netPayInWords.trim()) {
    out.netPayInWords = fieldFromString(r.netPayInWords, a.netPayInWords);
  }

  return out;
}

/** The year's totals from an income tax return. Figures that aren't printed stay out. */
export function mapTaxReturnExtract(payload: RawExtractPayload): { year: string | null; figures: Partial<Record<TaxFigure, ExtractedField<number>>> } {
  const r = payload.result ?? {};
  const a = payload.annotations ?? {};
  const fields = TAX_FIGURES.map((name) => [name, fieldFromMoney(r[name], a[name])] as const);
  return {
    year: typeof r.financialYear === "string" ? (yearNamed(r.financialYear) ?? null) : null,
    figures: Object.fromEntries(fields.filter(([, field]) => field.value !== null)),
  };
}

function normalizePaymentMode(raw: unknown): RentPaymentMode | null {
  if (typeof raw !== "string") return null;
  const l = raw.trim().toLowerCase();
  if (!l) return null;
  if (/\bupi|gpay|phonepe|paytm|bhim\b/.test(l)) return "upi";
  if (/\b(bank|neft|imps|rtgs|transfer|online)\b/.test(l)) return "bank_transfer";
  if (/\bcheque|check\b/.test(l)) return "cheque";
  if (/\bcash\b/.test(l)) return "cash";
  return "other";
}

export function mapRentReceiptExtract(payload: RawExtractPayload): RentReceiptExtraction {
  const r = payload.result ?? {};
  const a = payload.annotations ?? {};

  const periodFallback =
    typeof r.periodText === "string" ? parseMonthPeriod(r.periodText) : null;
  const pAnn = readAnnotation(a.periodText);

  const periodStart =
    parseISODate(typeof r.periodStart === "string" ? r.periodStart : null) !== null
      ? fieldFromDate(r.periodStart, a.periodStart)
      : periodFallback
        ? makeField(periodFallback.start, pAnn.page, pAnn.sourceText || String(r.periodText), pAnn.confidence, false)
        : fieldFromDate(null, a.periodStart);

  const periodEnd =
    parseISODate(typeof r.periodEnd === "string" ? r.periodEnd : null) !== null
      ? fieldFromDate(r.periodEnd, a.periodEnd)
      : periodFallback
        ? makeField(periodFallback.end, pAnn.page, pAnn.sourceText || String(r.periodText), pAnn.confidence, false)
        : fieldFromDate(null, a.periodEnd);

  const modeVal = normalizePaymentMode(r.paymentMode);
  const modeAnn = readAnnotation(a.paymentMode);

  const out: RentReceiptExtraction = {
    kind: "rent_receipt",
    landlordName: fieldFromString(r.landlordName, a.landlordName),
    propertyAddress: fieldFromString(r.propertyAddress, a.propertyAddress),
    rentAmount: fieldFromMoney(r.rentAmount, a.rentAmount),
    periodStart,
    periodEnd,
    paymentDate: fieldFromDate(r.paymentDate, a.paymentDate),
    paymentMode: makeField(
      modeVal,
      modeAnn.page,
      modeAnn.sourceText || (typeof r.paymentMode === "string" ? r.paymentMode : ""),
      modeVal === null ? 0 : modeAnn.confidence,
      false,
    ),
    landlordPanPresent: fieldFromBool(r.landlordPanPresent, a.landlordPanPresent),
  };

  if (r.revenueStampPresent !== undefined) {
    out.revenueStampPresent = fieldFromBool(r.revenueStampPresent, a.revenueStampPresent);
  }
  if (typeof r.receiptNumber === "string" && r.receiptNumber.trim()) {
    out.receiptNumber = fieldFromString(r.receiptNumber, a.receiptNumber);
  }

  return out;
}

export function mapUtilityBillExtract(payload: RawExtractPayload): UtilityBillExtraction {
  const r = payload.result ?? {};
  const a = payload.annotations ?? {};

  const billerField = fieldFromString(r.billerName, a.billerName);
  const rawCategory =
    typeof r.category === "string" && r.category.trim()
      ? r.category
      : (billerField.value ?? "");
  const catAnn = readAnnotation(a.category);

  const rawAcct = typeof r.accountRef === "string" ? r.accountRef : null;
  const acctAnn = readAnnotation(a.accountRef);
  const masked = maskLast4(rawAcct);

  const out: UtilityBillExtraction = {
    kind: "utility_bill",
    billerName: billerField,
    category: makeField(
      normalizeUtilityCategory(rawCategory),
      catAnn.page,
      catAnn.sourceText || rawCategory,
      rawCategory ? catAnn.confidence : 0,
      false,
    ),
    accountRefMasked: makeField(
      masked,
      acctAnn.page,
      masked ?? "",
      masked ? acctAnn.confidence : 0,
      false,
    ),
    billAmount: fieldFromMoney(r.billAmount, a.billAmount),
    billDate: fieldFromDate(r.billDate, a.billDate),
    dueDate: fieldFromDate(r.dueDate, a.dueDate),
  };

  if (r.billingPeriodStart !== undefined) {
    out.billingPeriodStart = fieldFromDate(r.billingPeriodStart, a.billingPeriodStart);
  }
  if (r.billingPeriodEnd !== undefined) {
    out.billingPeriodEnd = fieldFromDate(r.billingPeriodEnd, a.billingPeriodEnd);
  }
  if (r.lateFeeAmount !== undefined && r.lateFeeAmount !== null) {
    out.lateFeeAmount = fieldFromMoney(r.lateFeeAmount, a.lateFeeAmount);
  }

  return out;
}

export function mapExtractPayload(
  kind: Exclude<DocumentExtraction["kind"], never>,
  payload: RawExtractPayload,
): DocumentExtraction {
  switch (kind) {
    case "payslip":
      return mapPayslipExtract(payload);
    case "rent_receipt":
      return mapRentReceiptExtract(payload);
    case "utility_bill":
      return mapUtilityBillExtract(payload);
  }
}
