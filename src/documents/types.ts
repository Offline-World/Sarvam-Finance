import type { ISODate } from "../lib/money/dates";
import type { Entry, Recurring } from "../lib/money/types";

export type DocumentLanguage =
  | "en"
  | "hi"
  | "te"
  | "ta"
  | "kn"
  | "ml"
  | "mr"
  | "bn"
  | "gu"
  | "pa"
  | "or";

export type DocumentKind = "payslip" | "rent_receipt" | "utility_bill" | "other";

export type DocumentStatus = "uploaded" | "reading" | "needs_review" | "ready" | "failed";

export type DocumentFailureReason =
  | "password_protected"
  | "unreadable"
  | "unsupported_type"
  | "too_large"
  | "too_many_pages"
  | "rate_limited"
  | "balance_empty"
  | "parse_error";

export interface ExtractedField<T> {
  value: T | null;
  page: number;
  sourceText: string;
  confidence: number;
  confirmed: boolean;
}

export type EarningCode =
  | "basic"
  | "da"
  | "hra"
  | "special_allowance"
  | "conveyance"
  | "medical"
  | "lta"
  | "food"
  | "bonus"
  | "incentive"
  | "arrears"
  | "other";

export type DeductionCode =
  | "epf_employee"
  | "vpf"
  | "esi_employee"
  | "professional_tax"
  | "tds"
  | "lwf"
  | "loan_recovery"
  | "other";

export interface LineItem<Code extends string = string> {
  label: string;
  code: Code;
  amount: ExtractedField<number>;
}

export type SanitySeverity = "error" | "warning" | "info";

export interface SanityIssue {
  code: string;
  severity: SanitySeverity;
  fields: string[];
  messageKey: string;
}

export interface PayslipExtraction {
  kind: "payslip";
  employerName: ExtractedField<string>;
  payPeriodStart: ExtractedField<ISODate>;
  payPeriodEnd: ExtractedField<ISODate>;
  payDate: ExtractedField<ISODate>;
  earnings: LineItem<EarningCode>[];
  grossPay: ExtractedField<number>;
  deductions: LineItem<DeductionCode>[];
  totalDeductions: ExtractedField<number>;
  netPay: ExtractedField<number>;
  employerEpf?: ExtractedField<number>;
  paidDays?: ExtractedField<number>;
  lossOfPayDays?: ExtractedField<number>;
  netPayInWords?: ExtractedField<string>;
}

export type RentPaymentMode = "upi" | "bank_transfer" | "cheque" | "cash" | "other";

export interface RentReceiptExtraction {
  kind: "rent_receipt";
  landlordName: ExtractedField<string>;
  propertyAddress: ExtractedField<string>;
  rentAmount: ExtractedField<number>;
  periodStart: ExtractedField<ISODate>;
  periodEnd: ExtractedField<ISODate>;
  paymentDate: ExtractedField<ISODate>;
  paymentMode: ExtractedField<RentPaymentMode>;
  landlordPanPresent: ExtractedField<boolean>;
  revenueStampPresent?: ExtractedField<boolean>;
  receiptNumber?: ExtractedField<string>;
}

export type UtilityCategory =
  | "electricity"
  | "internet"
  | "mobile"
  | "gas"
  | "water"
  | "maintenance"
  | "other";

export interface UtilityBillExtraction {
  kind: "utility_bill";
  billerName: ExtractedField<string>;
  category: ExtractedField<UtilityCategory>;
  accountRefMasked: ExtractedField<string>;
  billAmount: ExtractedField<number>;
  billDate: ExtractedField<ISODate>;
  dueDate: ExtractedField<ISODate>;
  billingPeriodStart?: ExtractedField<ISODate>;
  billingPeriodEnd?: ExtractedField<ISODate>;
  lateFeeAmount?: ExtractedField<number>;
}

export type DocumentExtraction =
  | PayslipExtraction
  | RentReceiptExtraction
  | UtilityBillExtraction;

export type MoneyDraftSuggestion =
  | { kind: "recurring"; draft: Omit<Recurring, "id"> }
  | { kind: "entry"; draft: Omit<Entry, "id"> };

export interface DocumentReviewPayload {
  documentId: string;
  title: string;
  status: DocumentStatus;
  failureReason?: DocumentFailureReason;
  extraction: DocumentExtraction | null;
  checks: SanityIssue[];
  suggestedDraft: MoneyDraftSuggestion | null;
}

export interface Passage {
  documentId: string;
  title: string;
  page: number;
  text: string;
  score: number;
}

export interface DocumentChunk {
  documentId: string;
  title: string;
  page: number;
  section: "summary" | "earnings" | "deductions" | "terms" | "raw";
  content: string;
}

export type SearchDocumentsFn = (
  userId: string,
  query: string,
  limit: number,
) => Promise<Passage[]>;

export function makeField<T>(
  value: T | null,
  page: number,
  sourceText: string,
  confidence: number,
  confirmed = false,
): ExtractedField<T> {
  return {
    value,
    page: Math.max(1, Math.trunc(page)),
    sourceText: sourceText.trim(),
    confidence: Number.isFinite(confidence) ? Math.min(1, Math.max(0, confidence)) : 0,
    confirmed,
  };
}

