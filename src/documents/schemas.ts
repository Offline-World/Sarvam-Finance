import type { DocumentKind } from "./types";

/**
 * JSON Schemas for Sarvam Document AI `/doc-ai/v1/job/extract`.
 *
 * Uses single JSON Schema `type` strings (`"string"`, `"number"`, `"boolean"`,
 * `"object"`, `"array"`) as required by `sarvamai@1.1.25` `DocAiExtractRequest`.
 * Explicitly excludes PAN, Aadhaar, UAN, PF/ESI account IDs, and full bank
 * account numbers so sensitive PII is never requested from the extractor.
 */

export const PAYSLIP_EXTRACT_INSTRUCTIONS =
  "Extract ONLY current-month figures. Ignore YTD / Year-to-Date / cumulative columns. " +
  "If a row has a blank current-month cell and only a YTD value, omit that row. " +
  "Do NOT use Date of Joining as payDate. Exclude employer PF/CTC contributions from employee deductions. " +
  "Do NOT return PAN, Aadhaar, UAN, PF/ESI account IDs, or bank account numbers.";

export const PAYSLIP_EXTRACT_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    employerName: {
      type: "string",
      description: "Company or organization name at the top of the payslip.",
    },
    payPeriod: {
      type: "string",
      description: "Pay period month/year or date range (e.g. 'Nov 2026', '01-11-2026 to 30-11-2026').",
    },
    payDate: {
      type: "string",
      description: "Date salary is paid. Do NOT use Date of Joining.",
    },
    paidDays: {
      type: "number",
      description: "Number of paid/worked/present days in the current pay period.",
    },
    lossOfPayDays: {
      type: "number",
      description: "LOP / unpaid leave days in the current pay period, if shown.",
    },
    earnings: {
      type: "array",
      description:
        "Current-month earning line items ONLY. Ignore YTD/cumulative columns and omit rows whose current-month cell is blank.",
      items: {
        type: "object",
        properties: {
          label: { type: "string", description: "Earning component label as printed." },
          amount: { type: "number", description: "Current-month amount in INR." },
        },
        required: ["label", "amount"],
      },
    },
    grossPay: {
      type: "number",
      description: "Total current-month earnings (Gross Pay / Total Earnings) in INR. Exclude YTD.",
    },
    deductions: {
      type: "array",
      description:
        "Current-month employee deduction line items ONLY. Ignore YTD columns and exclude employer CTC/PF contributions.",
      items: {
        type: "object",
        properties: {
          label: { type: "string", description: "Deduction component label as printed." },
          amount: { type: "number", description: "Current-month amount in INR." },
        },
        required: ["label", "amount"],
      },
    },
    totalDeductions: {
      type: "number",
      description: "Total current-month deductions in INR (exclude YTD).",
    },
    netPay: {
      type: "number",
      description: "Current-month Net Pay / Net Amount / Take Home in INR (exclude YTD).",
    },
    employerEpf: {
      type: "number",
      description: "Employer PF/EPF contribution in INR if shown separately under CTC/employer contributions.",
    },
    netPayInWords: {
      type: "string",
      description: "Optional 'Amount in words' line if present.",
    },
  },
};

const TAX_RETURN_PROPERTIES = {
  documentKind: {
    type: "string",
    enum: ["payslip", "tax_return", "other"],
    description: "payslip: one month's pay from an employer. tax_return: an Indian income tax return, ITR form or ITR-V acknowledgement.",
  },
  financialYear: {
    type: "string",
    description: "Tax return only. Financial year the income was earned in, like '2025-26'. NOT the assessment year.",
  },
  yearSalary: { type: "number", description: "Tax return only. Gross salary for the whole year in INR, before the standard deduction." },
  otherIncome: { type: "number", description: "Tax return only. Income from other sources, such as interest, in INR." },
  taxableIncome: { type: "number", description: "Tax return only. Total taxable income in INR, after deductions." },
  taxTotal: { type: "number", description: "Tax return only. Total tax liability in INR, including cess." },
  taxPaid: { type: "number", description: "Tax return only. Total tax already paid in INR: TDS, advance tax and self-assessment tax." },
  refund: { type: "number", description: "Tax return only. Refund claimed or due in INR." },
};

/** One read covers both kinds of paper, because each page costs money. */
export const PAPER_EXTRACT_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: { ...(PAYSLIP_EXTRACT_SCHEMA.properties as object), ...TAX_RETURN_PROPERTIES },
};

export const PAPER_EXTRACT_INSTRUCTIONS =
  "First decide the documentKind, then fill ONLY the fields for that kind and leave the rest out. " +
  "On a tax return never fill the payslip fields. Copy printed amounts and never calculate one. " +
  `For a payslip: ${PAYSLIP_EXTRACT_INSTRUCTIONS}`;

export const RENT_RECEIPT_EXTRACT_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    landlordName: { type: "string", description: "Landlord name." },
    propertyAddress: { type: "string", description: "Rented property address." },
    rentAmount: { type: "number", description: "Rent amount paid in INR." },
    periodStart: { type: "string", description: "Start date of rent period if printed." },
    periodEnd: { type: "string", description: "End date of rent period if printed." },
    periodText: {
      type: "string",
      description: "Period text if start/end dates are not printed separately (e.g. 'Nov 2026').",
    },
    paymentDate: { type: "string", description: "Date rent was paid." },
    paymentMode: {
      type: "string",
      enum: ["upi", "bank_transfer", "cheque", "cash", "other"],
      description: "Mode of payment.",
    },
    landlordPanPresent: {
      type: "boolean",
      description: "True if a landlord PAN appears on the receipt. Do NOT return the PAN itself.",
    },
    revenueStampPresent: {
      type: "boolean",
      description: "True if a revenue stamp is visibly affixed, false if absent.",
    },
    receiptNumber: { type: "string", description: "Receipt number if printed." },
  },
};

export const UTILITY_BILL_EXTRACT_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    billerName: { type: "string", description: "Utility provider or society name." },
    category: {
      type: "string",
      enum: ["electricity", "internet", "mobile", "gas", "water", "maintenance", "other"],
      description: "Category of the utility or recurring bill.",
    },
    accountRef: {
      type: "string",
      description: "Consumer/account ID; will be masked to the last 4 digits.",
    },
    billAmount: { type: "number", description: "Total payable amount due for the current bill in INR." },
    billDate: { type: "string", description: "Date the bill was issued." },
    dueDate: { type: "string", description: "Payment due date." },
    billingPeriodStart: { type: "string", description: "Billing cycle start date if shown." },
    billingPeriodEnd: { type: "string", description: "Billing cycle end date if shown." },
    lateFeeAmount: { type: "number", description: "Late fee or surcharge amount in INR if shown." },
  },
};

export function getExtractSchemaForKind(kind: DocumentKind): Record<string, unknown> | null {
  switch (kind) {
    case "payslip":
      return PAYSLIP_EXTRACT_SCHEMA;
    case "rent_receipt":
      return RENT_RECEIPT_EXTRACT_SCHEMA;
    case "utility_bill":
      return UTILITY_BILL_EXTRACT_SCHEMA;
    case "other":
      return null;
  }
}

export function getExtractInstructionsForKind(kind: DocumentKind): string | undefined {
  if (kind === "payslip") return PAYSLIP_EXTRACT_INSTRUCTIONS;
  return undefined;
}
