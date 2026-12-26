import { z } from "zod";
import type { PayslipExtraction } from "./types";

const PAY_FIGURES = ["netPay", "grossPay", "totalDeductions", "basic", "hra", "epf_employee", "professional_tax", "tds"] as const;
export const TAX_FIGURES = ["yearSalary", "otherIncome", "taxableIncome", "taxTotal", "taxPaid", "refund"] as const;
export type TaxFigure = (typeof TAX_FIGURES)[number];
/** The payslip and tax return figures a question can ask about. Used by the browser and the server. */
export const FIGURES = [...PAY_FIGURES, ...TAX_FIGURES] as const;
export type Figure = (typeof FIGURES)[number];

/** A payslip or tax return the person has checked. The browser sends it with each question, because nothing is stored on the server. */
export const confirmedPayslip = z.strictObject({
  id: z.string().min(1).max(100),
  title: z.string().trim().min(1).max(200),
  /** The month it pays for, when known: "2026-11". */
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  /** The financial year of a tax return: "2025-26". */
  year: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  figures: z.partialRecord(z.enum(FIGURES), z.number().nonnegative().max(1e12)),
});
export type ConfirmedPayslip = z.infer<typeof confirmedPayslip>;

/** Lines with the same meaning, such as two TDS rows, are added together. */
export function figuresFrom(slip: PayslipExtraction): ConfirmedPayslip["figures"] {
  const figures: ConfirmedPayslip["figures"] = {};
  for (const name of PAY_FIGURES) {
    const amounts = name === "netPay" || name === "grossPay" || name === "totalDeductions"
      ? [slip[name].value]
      : [...slip.earnings, ...slip.deductions].filter(({ code }) => code === name).map(({ amount }) => amount.value);
    const known = amounts.filter((amount) => amount !== null);
    if (known.length > 0) figures[name] = known.reduce((sum, amount) => sum + amount, 0);
  }
  return figures;
}

/** "How much tax was deducted?" is about TDS, though it never says so. */
export const TAX_TAKEN = /\btax\b.{0,20}\b(deducted|cut|withheld)\b|\b(deducted|cut|withheld)\b.{0,20}\btax\b/i;

const TAX_I_PAID = /\btax\b.{0,12}\bi\b.{0,6}\bpa(y|id)\b|\btax paid\b/i;
const ABOUT_A_YEAR = /\bitr\b|tax return|annual|yearly|(for|in) the year|a year/i;
/** Words that only a tax return can answer. */
export const ON_A_RETURN = new RegExp(`\\bitr\\b|tax return|(tax|my) refund|refund (for|from) 20\\d\\d|taxable income|total tax|रिफंड|రీఫండ్|రిఫండ్|${TAX_I_PAID.source}`, "i");

/** Which figure a question is about, from its words. */
export function figureAsked(question: string): Figure | undefined {
  if (/professional tax|\bpt\b/i.test(question)) return "professional_tax";
  if (/refund|रिफंड|రీఫండ్|రిఫండ్/i.test(question)) return "refund";
  if (/taxable|टैक्सेबल|కర యోగ్య|ట్యాక్సబుల్/i.test(question)) return "taxableIncome";
  if (/total tax|tax liability|कुल टैक्स|మొత్తం ట్యాక్స్/i.test(question)) return "taxTotal";
  if (TAX_I_PAID.test(question)) return "taxPaid";
  if (/other income|other sources/i.test(question)) return "otherIncome";
  if (/salary|gross|सैलरी|వేతనం|జీతం/i.test(question) && ABOUT_A_YEAR.test(question)) return "yearSalary";
  if (TAX_TAKEN.test(question)) return "tds";
  if (/tds|income tax|టిడిఎస్|టీడీఎస్|टीडीएस/i.test(question)) return "tds";
  if (/employer|నియామకుడు|नियोक्ता/i.test(question)) return;
  if (/epf|\bpf\b|provident|पीएफ|పీఎఫ్/i.test(question)) return "epf_employee";
  if (/deduction|కట్|कटौती/i.test(question)) return "totalDeductions";
  if (/gross|గ్రాస్|ग्रॉस/i.test(question)) return "grossPay";
  if (/basic|బేసిక్|बेसिक|मूल वेतन/i.test(question)) return "basic";
  if (/\bhra\b|rent allowance/i.test(question)) return "hra";
  if (/net|take.?home|salary|జీతం|నెట్|सैलरी|वेतन|नेट/i.test(question)) return "netPay";
}

/** A financial year named in a question: "2025-26". The second part is always the year after, so "2026-11" is a month. */
export function yearNamed(question: string): string | undefined {
  const match = /\b(20\d{2})\s*[-–/]\s*(?:20)?(\d{2})\b/.exec(question);
  return match && (Number(match[1]) + 1) % 100 === Number(match[2]) ? `${match[1]}-${match[2]}` : undefined;
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** A month named without a year, as "11". "May" and "march" only count after "in", "for" or "of". */
export function monthNamed(question: string): string | undefined {
  const text = question.toLowerCase();
  const at = MONTHS.findIndex((month) =>
    (month === "may" || month === "march" ? new RegExp(`\\b(in|for|of) ${month}\\b`) : new RegExp(`\\b${month}\\b`)).test(text));
  return at < 0 ? undefined : String(at + 1).padStart(2, "0");
}
