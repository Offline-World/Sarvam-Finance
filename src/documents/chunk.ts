import { redactPiiText } from "./redact";
import type {
  DocumentChunk,
  DocumentExtraction,
  LineItem,
  PayslipExtraction,
  RentReceiptExtraction,
  UtilityBillExtraction,
} from "./types";

function formatLineItems(items: LineItem[]): string {
  return items
    .filter((i) => i.amount.value !== null)
    .map((i) => `${i.label} (${i.code}) = ${i.amount.value}`)
    .join(", ");
}

function chunkPayslip(
  documentId: string,
  title: string,
  doc: PayslipExtraction,
): DocumentChunk[] {
  const chunks: DocumentChunk[] = [];
  const page = doc.netPay.page || 1;

  const summaryParts = [
    title,
    doc.employerName.value ? `Employer: ${doc.employerName.value}` : null,
    doc.payPeriodStart.value && doc.payPeriodEnd.value
      ? `Pay Period: ${doc.payPeriodStart.value} to ${doc.payPeriodEnd.value}`
      : null,
    doc.payDate.value ? `Pay Date: ${doc.payDate.value}` : null,
    doc.paidDays?.value !== null && doc.paidDays?.value !== undefined
      ? `Paid Days: ${doc.paidDays.value}`
      : null,
    doc.grossPay.value !== null ? `Gross Pay: ${doc.grossPay.value}` : null,
    doc.totalDeductions.value !== null ? `Total Deductions: ${doc.totalDeductions.value}` : null,
    doc.netPay.value !== null ? `Net Pay: ${doc.netPay.value}` : null,
  ].filter(Boolean);

  chunks.push({
    documentId,
    title,
    page,
    section: "summary",
    content: redactPiiText(summaryParts.join(" | ")),
  });

  if (doc.earnings.length > 0) {
    const line = formatLineItems(doc.earnings);
    if (line) {
      chunks.push({
        documentId,
        title,
        page: doc.earnings[0]?.amount.page ?? page,
        section: "earnings",
        content: redactPiiText(
          `${title} | Earnings: ${line}${doc.grossPay.value !== null ? `, Total Earnings = ${doc.grossPay.value}` : ""}`,
        ),
      });
    }
  }

  if (doc.deductions.length > 0) {
    const line = formatLineItems(doc.deductions);
    if (line) {
      chunks.push({
        documentId,
        title,
        page: doc.deductions[0]?.amount.page ?? page,
        section: "deductions",
        content: redactPiiText(
          `${title} | Deductions: ${line}${doc.totalDeductions.value !== null ? `, Total Deductions = ${doc.totalDeductions.value}` : ""}`,
        ),
      });
    }
  }

  return chunks;
}

function chunkRentReceipt(
  documentId: string,
  title: string,
  doc: RentReceiptExtraction,
): DocumentChunk[] {
  const parts = [
    title,
    doc.landlordName.value ? `Landlord: ${doc.landlordName.value}` : null,
    doc.propertyAddress.value ? `Property: ${doc.propertyAddress.value}` : null,
    doc.rentAmount.value !== null ? `Rent Amount: ${doc.rentAmount.value}` : null,
    doc.periodStart.value && doc.periodEnd.value
      ? `Period: ${doc.periodStart.value} to ${doc.periodEnd.value}`
      : null,
    doc.paymentDate.value ? `Payment Date: ${doc.paymentDate.value}` : null,
    doc.paymentMode.value ? `Mode: ${doc.paymentMode.value}` : null,
    doc.landlordPanPresent.value !== null
      ? `Landlord PAN Present: ${doc.landlordPanPresent.value}`
      : null,
    doc.revenueStampPresent?.value !== null && doc.revenueStampPresent?.value !== undefined
      ? `Revenue Stamp Present: ${doc.revenueStampPresent.value}`
      : null,
  ].filter(Boolean);

  return [
    {
      documentId,
      title,
      page: doc.rentAmount.page || 1,
      section: "summary",
      content: redactPiiText(parts.join(" | ")),
    },
  ];
}

function chunkUtilityBill(
  documentId: string,
  title: string,
  doc: UtilityBillExtraction,
): DocumentChunk[] {
  const parts = [
    title,
    doc.billerName.value ? `Biller: ${doc.billerName.value}` : null,
    doc.category.value ? `Category: ${doc.category.value}` : null,
    doc.accountRefMasked.value ? `Account: ${doc.accountRefMasked.value}` : null,
    doc.billAmount.value !== null ? `Bill Amount: ${doc.billAmount.value}` : null,
    doc.billDate.value ? `Bill Date: ${doc.billDate.value}` : null,
    doc.dueDate.value ? `Due Date: ${doc.dueDate.value}` : null,
    doc.lateFeeAmount?.value !== null && doc.lateFeeAmount?.value !== undefined
      ? `Late Fee: ${doc.lateFeeAmount.value}`
      : null,
  ].filter(Boolean);

  return [
    {
      documentId,
      title,
      page: doc.billAmount.page || 1,
      section: "summary",
      content: redactPiiText(parts.join(" | ")),
    },
  ];
}

export function buildChunksFromExtraction(
  documentId: string,
  title: string,
  extraction: DocumentExtraction,
): DocumentChunk[] {
  switch (extraction.kind) {
    case "payslip":
      return chunkPayslip(documentId, title, extraction);
    case "rent_receipt":
      return chunkRentReceipt(documentId, title, extraction);
    case "utility_bill":
      return chunkUtilityBill(documentId, title, extraction);
  }
}

export function chunkRawText(
  documentId: string,
  title: string,
  page: number,
  rawText: string,
  maxChars = 1_400,
): DocumentChunk[] {
  const cleaned = redactPiiText(rawText).trim();
  if (!cleaned) return [];

  const blocks = cleaned.split(/\n{2,}/);
  const chunks: DocumentChunk[] = [];
  let buffer = "";

  const flush = () => {
    const text = buffer.trim();
    if (!text) return;
    chunks.push({
      documentId,
      title,
      page: Math.max(1, Math.trunc(page)),
      section: "raw",
      content: `${title} | Page ${page} | ${text}`,
    });
    buffer = "";
  };

  for (const block of blocks) {
    if (!buffer) {
      buffer = block;
    } else if (buffer.length + 2 + block.length <= maxChars) {
      buffer += `\n\n${block}`;
    } else {
      flush();
      buffer = block;
    }
  }
  flush();

  return chunks;
}

