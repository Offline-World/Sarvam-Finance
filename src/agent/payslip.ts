import "server-only";
import { z } from "zod";
import { sampleReadyPayslip, searchDocumentsFake } from "../documents/fake";
import { parseMonthPeriod } from "../documents/normalize";

const field = z.enum(["netPay", "grossPay", "totalDeductions", "basic", "hra", "epf_employee", "professional_tax", "tds"]);
export const documentInput = z.strictObject({
  query: z.string().trim().min(1).max(1500),
  field: field.optional(),
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
});
export const documentFacts = z.strictObject({
  documentId: z.string().min(1),
  title: z.string().min(1),
  page: z.number().int().positive(),
  periodStart: z.iso.date(),
  field,
  amount: z.number(),
});

const keywords: Record<z.infer<typeof field>, string> = {
  netPay: "net pay", grossPay: "gross", totalDeductions: "deductions",
  basic: "basic", hra: "HRA", epf_employee: "EPF", professional_tax: "professional tax", tds: "TDS",
};

function inferField(query: string): z.infer<typeof field> | undefined {
  if (/tds|టిడిఎస్|టీడీఎస్|टीडीएस/i.test(query)) return "tds";
  if (/employer|నియామకుడు|नियोक्ता/i.test(query)) return;
  if (/epf|\bpf\b|provident|पीएफ|పీఎఫ్/i.test(query)) return "epf_employee";
  if (/professional tax|\bpt\b/i.test(query)) return "professional_tax";
  if (/deduction|కట్|कटौती/i.test(query)) return "totalDeductions";
  if (/gross|గ్రాస్|ग्रॉस/i.test(query)) return "grossPay";
  if (/basic|బేసిక్|बेसिक/i.test(query)) return "basic";
  if (/\bhra\b/i.test(query)) return "hra";
  if (/net|take.?home|salary|జీతం|నెట్|सैलरी|नेट/i.test(query)) return "netPay";
}

/** The figure a question is about, and any month it asks for. */
export function documentRequest(input: z.infer<typeof documentInput>) {
  return {
    field: input.field ?? inferField(input.query),
    periods: [input.period, parseMonthPeriod(input.query)?.start.slice(0, 7)].filter((period) => period !== undefined),
  };
}

// The demo index represents a confirmed synthetic payslip. The separate review fixture stays private.
export async function searchSample(input: z.infer<typeof documentInput>) {
  const { field: requested, periods } = documentRequest(input);
  if (!requested) return null;
  const sample = sampleReadyPayslip();
  if (sample.status !== "ready") return null;
  const confirmed = sample.extraction;
  const start = confirmed.payPeriodStart;
  if (!start.confirmed || !start.value) return null;
  if (periods.some((period) => start.value?.slice(0, 7) !== period)) return null;
  const value = requested === "netPay" || requested === "grossPay" || requested === "totalDeductions"
    ? confirmed[requested]
    : [...confirmed.earnings, ...confirmed.deductions].find((item) => item.code === requested)?.amount;
  if (!value?.confirmed || value.value === null) return null;

  const hits = await searchDocumentsFake("sample", input.query + " " + keywords[requested], 3);
  const source = hits.find((hit) => hit.documentId === sample.documentId && hit.page === value.page);
  if (!source) return null;
  return { documentId: source.documentId, title: source.title, page: source.page,
    field: requested, amount: value.value, periodStart: start.value };
}
