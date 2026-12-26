import "server-only";
import { z } from "zod";
import { sampleReadyPayslip, SAMPLE_TITLE } from "../documents/fake";
import { parseMonthPeriod } from "../documents/normalize";
import { FIGURES, figureAsked, figuresFrom, monthNamed, TAX_FIGURES, yearNamed, type ConfirmedPayslip } from "../documents/payslip-figures";

const field = z.enum(FIGURES);
export const documentInput = z.strictObject({
  query: z.string().trim().min(1).max(1500),
  field: field.optional(),
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
});
export const documentFacts = z.strictObject({
  documentId: z.string().min(1),
  title: z.string().min(1),
  month: z.string().optional(),
  field,
  amount: z.number(),
});

/** The figure a question is about, and any month ("2026-11", or "11" when no year is given) or tax year ("2025-26") it asks for. */
export function documentRequest({ query, field, period }: z.infer<typeof documentInput>) {
  const written = parseMonthPeriod(query)?.start.slice(0, 7);
  return {
    field: field ?? figureAsked(query),
    // The person's own words win. The model may add a year they never gave.
    month: written ?? monthNamed(query) ?? period,
    year: yearNamed(query),
  };
}

/** The first paper, newest first, that has the figure for the month or tax year asked about. */
export function searchPayslips(payslips: ConfirmedPayslip[], input: z.infer<typeof documentInput>): z.infer<typeof documentFacts> | null {
  const { field, month, year } = documentRequest(input);
  if (!field) return null;
  const isTax = TAX_FIGURES.some((name) => name === field);
  const match = payslips.find((slip) =>
    slip.figures[field] !== undefined && (isTax ? !year || slip.year === year : !month || slip.month?.endsWith(month)));
  return match ? { documentId: match.id, title: match.title, month: match.month, field, amount: match.figures[field]! } : null;
}

/** The made-up payslip, for the demo tool page and tests. */
export function samplePayslips(): ConfirmedPayslip[] {
  const { documentId, extraction } = sampleReadyPayslip();
  return [{ id: documentId, title: SAMPLE_TITLE, month: extraction.payPeriodStart.value?.slice(0, 7), figures: figuresFrom(extraction) }];
}
