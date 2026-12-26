import { isValidISODate } from "./normalize";
import type {
  DocumentExtraction,
  MoneyDraftSuggestion,
  PayslipExtraction,
  RentReceiptExtraction,
  SanityIssue,
  UtilityBillExtraction,
} from "./types";

export const ROUNDING_TOLERANCE = 1;
export const CONFIDENCE_REVIEW_THRESHOLD = 0.75;
export const ESI_GROSS_CEILING = 21_000;
export const HRA_PAN_ANNUAL_THRESHOLD = 100_000;
export const CASH_STAMP_THRESHOLD = 5_000;

function sumAmounts(items: { amount: { value: number | null } }[]): number {
  let total = 0;
  for (const item of items) {
    if (typeof item.amount.value === "number" && Number.isFinite(item.amount.value)) {
      total += item.amount.value;
    }
  }
  return total;
}

function checkFiniteNonNegative(
  issues: SanityIssue[],
  fieldPath: string,
  value: number | null,
  mustBePositive = false,
) {
  if (value === null) return;
  if (!Number.isFinite(value) || value < 0 || (mustBePositive && value <= 0)) {
    issues.push({
      code: "finite_non_negative",
      severity: "error",
      fields: [fieldPath],
      messageKey: "documents.checks.finiteNonNegative",
    });
  }
}

function checkConfidence(
  issues: SanityIssue[],
  fieldPath: string,
  confidence: number,
  threshold = CONFIDENCE_REVIEW_THRESHOLD,
) {
  if (confidence < threshold) {
    issues.push({
      code: "confidence_gate",
      severity: "warning",
      fields: [fieldPath],
      messageKey: "documents.checks.lowConfidence",
    });
  }
}

function dayOfMonthFromIso(date: string | null): number | null {
  if (!isValidISODate(date)) return null;
  const day = Number(date.slice(8, 10));
  return day >= 1 && day <= 31 ? day : null;
}

function validatePayslip(doc: PayslipExtraction): {
  checks: SanityIssue[];
  suggestedDraft: MoneyDraftSuggestion | null;
} {
  const issues: SanityIssue[] = [];

  checkFiniteNonNegative(issues, "grossPay", doc.grossPay.value, true);
  checkFiniteNonNegative(issues, "totalDeductions", doc.totalDeductions.value, false);
  checkFiniteNonNegative(issues, "netPay", doc.netPay.value, true);

  checkConfidence(issues, "netPay", doc.netPay.confidence);
  checkConfidence(issues, "grossPay", doc.grossPay.confidence);
  checkConfidence(issues, "totalDeductions", doc.totalDeductions.confidence);
  if (doc.payDate.value !== null) {
    checkConfidence(issues, "payDate", doc.payDate.confidence);
  }

  if (doc.earnings.length > 0 && doc.grossPay.value !== null) {
    const earningsSum = sumAmounts(doc.earnings);
    if (Math.abs(earningsSum - doc.grossPay.value) > ROUNDING_TOLERANCE) {
      issues.push({
        code: "earnings_sum",
        severity: "warning",
        fields: ["earnings", "grossPay"],
        messageKey: "documents.checks.earningsSum",
      });
    }
  }

  if (doc.deductions.length > 0 && doc.totalDeductions.value !== null) {
    const deductionsSum = sumAmounts(doc.deductions);
    if (Math.abs(deductionsSum - doc.totalDeductions.value) > ROUNDING_TOLERANCE) {
      issues.push({
        code: "deductions_sum",
        severity: "warning",
        fields: ["deductions", "totalDeductions"],
        messageKey: "documents.checks.deductionsSum",
      });
    }
  }

  if (
    doc.grossPay.value !== null &&
    doc.totalDeductions.value !== null &&
    doc.netPay.value !== null
  ) {
    const expectedNet = doc.grossPay.value - doc.totalDeductions.value;
    if (Math.abs(expectedNet - doc.netPay.value) > ROUNDING_TOLERANCE) {
      issues.push({
        code: "net_pay_balance",
        severity: "error",
        fields: ["grossPay", "totalDeductions", "netPay"],
        messageKey: "documents.checks.netPayBalance",
      });
    }
  }

  if (
    doc.grossPay.value !== null &&
    doc.netPay.value !== null &&
    doc.netPay.value > doc.grossPay.value + ROUNDING_TOLERANCE
  ) {
    issues.push({
      code: "net_le_gross",
      severity: "error",
      fields: ["netPay", "grossPay"],
      messageKey: "documents.checks.netExceedsGross",
    });
  }

  if (doc.employerEpf?.value && doc.employerEpf.value > 0) {
    const matchingDeduction = doc.deductions.find(
      (d) =>
        d.code === "epf_employee" &&
        typeof d.amount.value === "number" &&
        /employer/i.test(d.label),
    );
    if (matchingDeduction) {
      issues.push({
        code: "epf_not_double_counted",
        severity: "warning",
        fields: ["deductions", "employerEpf"],
        messageKey: "documents.checks.epfDoubleCounted",
      });
    }
  }

  const hasEsi = doc.deductions.some(
    (d) => d.code === "esi_employee" && (d.amount.value ?? 0) > 0,
  );
  if (hasEsi && doc.grossPay.value !== null && doc.grossPay.value > ESI_GROSS_CEILING) {
    issues.push({
      code: "esi_ceiling",
      severity: "warning",
      fields: ["deductions", "grossPay"],
      messageKey: "documents.checks.esiCeiling",
    });
  }

  if (doc.payPeriodStart.value !== null && !isValidISODate(doc.payPeriodStart.value)) {
    issues.push({
      code: "date_order",
      severity: "error",
      fields: ["payPeriodStart"],
      messageKey: "documents.checks.invalidDate",
    });
  }
  if (doc.payPeriodEnd.value !== null && !isValidISODate(doc.payPeriodEnd.value)) {
    issues.push({
      code: "date_order",
      severity: "error",
      fields: ["payPeriodEnd"],
      messageKey: "documents.checks.invalidDate",
    });
  }
  if (
    isValidISODate(doc.payPeriodStart.value) &&
    isValidISODate(doc.payPeriodEnd.value) &&
    doc.payPeriodStart.value > doc.payPeriodEnd.value
  ) {
    issues.push({
      code: "date_order",
      severity: "warning",
      fields: ["payPeriodStart", "payPeriodEnd"],
      messageKey: "documents.checks.dateOrder",
    });
  }

  const hasError = issues.some((i) => i.severity === "error");
  const payDay = dayOfMonthFromIso(doc.payDate.value);
  const suggestedDraft: MoneyDraftSuggestion | null =
    !hasError && doc.netPay.value !== null && doc.netPay.value > 0 && payDay !== null
      ? {
          kind: "recurring",
          draft: {
            name: "Salary",
            direction: "in",
            amount: doc.netPay.value,
            day: payDay,
            flexibility: "fixed",
          },
        }
      : null;

  return { checks: issues, suggestedDraft };
}

function validateRentReceipt(doc: RentReceiptExtraction): {
  checks: SanityIssue[];
  suggestedDraft: MoneyDraftSuggestion | null;
} {
  const issues: SanityIssue[] = [];

  checkFiniteNonNegative(issues, "rentAmount", doc.rentAmount.value, true);
  checkConfidence(issues, "rentAmount", doc.rentAmount.confidence);

  if (
    isValidISODate(doc.periodStart.value) &&
    isValidISODate(doc.periodEnd.value) &&
    doc.periodStart.value > doc.periodEnd.value
  ) {
    issues.push({
      code: "date_order",
      severity: "warning",
      fields: ["periodStart", "periodEnd"],
      messageKey: "documents.checks.dateOrder",
    });
  }

  if (
    doc.rentAmount.value !== null &&
    doc.rentAmount.value * 12 > HRA_PAN_ANNUAL_THRESHOLD &&
    doc.landlordPanPresent.value === false
  ) {
    issues.push({
      code: "rent_pan_advisory",
      severity: "info",
      fields: ["landlordPanPresent", "rentAmount"],
      messageKey: "documents.checks.rentPanAdvisory",
    });
  }

  if (
    doc.paymentMode.value === "cash" &&
    doc.rentAmount.value !== null &&
    doc.rentAmount.value > CASH_STAMP_THRESHOLD &&
    doc.revenueStampPresent?.value === false
  ) {
    issues.push({
      code: "rent_stamp_advisory",
      severity: "info",
      fields: ["revenueStampPresent", "paymentMode", "rentAmount"],
      messageKey: "documents.checks.rentStampAdvisory",
    });
  }

  const hasError = issues.some((i) => i.severity === "error");
  const day = dayOfMonthFromIso(doc.paymentDate.value);
  const suggestedDraft: MoneyDraftSuggestion | null =
    !hasError && doc.rentAmount.value !== null && doc.rentAmount.value > 0 && day !== null
      ? {
          kind: "recurring",
          draft: {
            name: "Rent",
            direction: "out",
            amount: doc.rentAmount.value,
            day,
            flexibility: "fixed",
          },
        }
      : null;

  return { checks: issues, suggestedDraft };
}

function validateUtilityBill(doc: UtilityBillExtraction): {
  checks: SanityIssue[];
  suggestedDraft: MoneyDraftSuggestion | null;
} {
  const issues: SanityIssue[] = [];

  checkFiniteNonNegative(issues, "billAmount", doc.billAmount.value, true);
  checkConfidence(issues, "billAmount", doc.billAmount.confidence);
  checkConfidence(issues, "dueDate", doc.dueDate.confidence);

  if (doc.dueDate.value !== null && !isValidISODate(doc.dueDate.value)) {
    issues.push({
      code: "date_order",
      severity: "error",
      fields: ["dueDate"],
      messageKey: "documents.checks.invalidDate",
    });
  }
  if (
    isValidISODate(doc.billDate.value) &&
    isValidISODate(doc.dueDate.value) &&
    doc.billDate.value > doc.dueDate.value
  ) {
    issues.push({
      code: "date_order",
      severity: "warning",
      fields: ["billDate", "dueDate"],
      messageKey: "documents.checks.dateOrder",
    });
  }

  const hasError = issues.some((i) => i.severity === "error");
  const dueDay = dayOfMonthFromIso(doc.dueDate.value);
  const name = doc.billerName.value?.trim() || doc.category.value || "Utility Bill";
  const suggestedDraft: MoneyDraftSuggestion | null =
    !hasError && doc.billAmount.value !== null && doc.billAmount.value > 0 && dueDay !== null
      ? {
          kind: "recurring",
          draft: {
            name,
            direction: "out",
            amount: doc.billAmount.value,
            day: dueDay,
            flexibility: "fixed",
          },
        }
      : null;

  return { checks: issues, suggestedDraft };
}

export function validateExtraction(doc: DocumentExtraction): {
  checks: SanityIssue[];
  suggestedDraft: MoneyDraftSuggestion | null;
} {
  switch (doc.kind) {
    case "payslip":
      return validatePayslip(doc);
    case "rent_receipt":
      return validateRentReceipt(doc);
    case "utility_bill":
      return validateUtilityBill(doc);
  }
}

