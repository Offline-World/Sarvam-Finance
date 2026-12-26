import type { TextKey } from "@/i18n";
import { samplePayslipExtraction } from "@/documents/fake";
import { paperFields, type AppState, type Paper, type PaperField } from "./store";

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
};

/** What a person types in for their own payslip. */
export const ownFields: readonly PaperField[] = ["net", "paidOn", "basic", "hra"];

/** The made-up payslip the agent searches, so Papers and Ask always show the same numbers. */
export const samplePayslip = readSample();

function readSample(): Record<PaperField, string> {
  const slip = samplePayslipExtraction();
  const lines = new Map([...slip.earnings, ...slip.deductions].map((line) => [line.code as string, line.amount.value]));
  return {
    net: String(slip.netPay.value),
    paidOn: String(slip.payDate.value),
    gross: String(slip.grossPay.value),
    basic: String(lines.get("basic")),
    hra: String(lines.get("hra")),
    deductions: String(slip.totalDeductions.value),
    epf: String(lines.get("epf_employee")),
    tax: String(lines.get("professional_tax")),
    tds: String(lines.get("tds")),
  };
}

const agentFields: Record<string, PaperField> = {
  netPay: "net",
  grossPay: "gross",
  totalDeductions: "deductions",
  basic: "basic",
  hra: "hra",
  epf_employee: "epf",
  professional_tax: "tax",
  tds: "tds",
};

/** The agent's name for a payslip figure, as the name used on screen. */
export const paperField = (agentField: string | undefined): PaperField | undefined => agentFields[agentField ?? ""];

/** The paper answers come from: the newest one the person has confirmed. */
export function confirmedPaper(app: AppState): Paper | undefined {
  return app.papers.find((paper) => paper.status === "ready");
}

/** True when that paper is the sample exactly as the agent knows it. If a number was corrected, only this browser knows it. */
export function agentKnowsPaper(app: AppState): boolean {
  const paper = confirmedPaper(app);
  return !!paper?.sample && paperFields.every((name) => paper.fields[name] === samplePayslip[name]);
}
