import {
  makeField,
  type DocumentReviewPayload,
  type Passage,
  type PayslipExtraction,
} from "./types";

const SAMPLE_DOC_ID = "doc-sample-payslip-2026-11";
export const SAMPLE_TITLE = "Sample Payslip - Nov 2026";

/** Confirmed sample for search. The review screen uses a separate unconfirmed fixture. */
export function sampleReadyPayslip() {
  return {
    documentId: SAMPLE_DOC_ID,
    status: "ready" as const,
    extraction: samplePayslipExtraction(true),
  };
}

export function samplePayslipExtraction(confirmed = false): PayslipExtraction {
  return {
    kind: "payslip",
    employerName: makeField("Acme Softwares Pvt Ltd", 1, "Acme Softwares Pvt Ltd", 0.99, confirmed),
    payPeriodStart: makeField("2026-11-01", 1, "Pay Period: Nov 2026", 0.96, confirmed),
    payPeriodEnd: makeField("2026-11-30", 1, "Pay Period: Nov 2026", 0.96, confirmed),
    payDate: makeField("2026-12-01", 1, "Pay Date: 01/12/2026", 0.98, confirmed),
    earnings: [
      {
        label: "Basic Salary",
        code: "basic",
        amount: makeField(32000, 1, "Basic Salary 32,000.00", 0.99, confirmed),
      },
      {
        label: "HRA",
        code: "hra",
        amount: makeField(16000, 1, "HRA 16,000.00", 0.99, confirmed),
      },
      {
        label: "Special Allowance",
        code: "special_allowance",
        amount: makeField(24000, 1, "Special Allowance 24,000.00", 0.98, confirmed),
      },
    ],
    grossPay: makeField(72000, 1, "Total Earnings 72,000.00", 0.99, confirmed),
    deductions: [
      {
        label: "Provident Fund (Employee)",
        code: "epf_employee",
        amount: makeField(1800, 1, "PF 1,800.00", 0.98, confirmed),
      },
      {
        label: "Professional Tax",
        code: "professional_tax",
        amount: makeField(200, 1, "PT 200.00", 0.99, confirmed),
      },
      {
        label: "TDS",
        code: "tds",
        amount: makeField(5000, 1, "Income Tax (TDS) 5,000.00", 0.97, confirmed),
      },
    ],
    totalDeductions: makeField(7000, 1, "Total Deductions 7,000.00", 0.99, confirmed),
    netPay: makeField(65000, 1, "Net Pay: Rs. 65,000.00", 0.99, confirmed),
    employerEpf: makeField(1800, 1, "Employer PF Contribution: 1,800.00", 0.95, confirmed),
    paidDays: makeField(30, 1, "Paid Days: 30", 0.99, confirmed),
    lossOfPayDays: makeField(0, 1, "LOP Days: 0", 0.99, confirmed),
  };
}

export function samplePayslipReviewPayload(): DocumentReviewPayload {
  return {
    documentId: SAMPLE_DOC_ID,
    title: SAMPLE_TITLE,
    status: "needs_review",
    extraction: samplePayslipExtraction(false),
    checks: [],
    suggestedDraft: {
      kind: "recurring",
      draft: {
        name: "Salary",
        direction: "in",
        amount: 65000,
        day: 1,
        flexibility: "fixed",
      },
    },
  };
}

const SAMPLE_PASSAGES: Passage[] = [
  {
    documentId: SAMPLE_DOC_ID,
    title: SAMPLE_TITLE,
    page: 1,
    text: "Sample Payslip - Nov 2026 | Acme Softwares Pvt Ltd | Pay Period: 2026-11-01 to 2026-11-30 | Pay Date: 2026-12-01 | Gross Pay: 72000 | Total Deductions: 7000 | Net Pay: 65000",
    score: 0.92,
  },
  {
    documentId: SAMPLE_DOC_ID,
    title: SAMPLE_TITLE,
    page: 1,
    text: "Sample Payslip - Nov 2026 | Earnings: Basic Salary (basic) = 32000, HRA (hra) = 16000, Special Allowance (special_allowance) = 24000, Total Earnings = 72000",
    score: 0.85,
  },
  {
    documentId: SAMPLE_DOC_ID,
    title: SAMPLE_TITLE,
    page: 1,
    text: "Sample Payslip - Nov 2026 | Deductions: Provident Fund (Employee) (epf_employee) = 1800, Professional Tax (professional_tax) = 200, TDS (tds) = 5000, Total Deductions = 7000",
    score: 0.84,
  },
];

export async function searchDocumentsFake(
  userId: string,
  query: string,
  limit = 5,
): Promise<Passage[]> {
  if (!userId.trim() || !query.trim() || limit <= 0) return [];
  const q = query.toLowerCase();

  const wantsEarnings = /(basic|hra|allowance|gross|earning|జీతం|వేతనం|सैलरी|बेसिक|కమాయ)/i.test(q);
  const wantsDeductions = /(pf|epf|tds|tax|pt|deduct|cut|కట్|పన్ను|टैक्स|कट)/i.test(q);
  const wantsNet = /(salary|net|take.?home|pay|payslip|జీతం|నెట్|सैलरी|नेट)/i.test(q);

  if (!wantsEarnings && !wantsDeductions && !wantsNet) return [];

  const scored = SAMPLE_PASSAGES.map((p) => {
    let boost = 0;
    if (wantsNet && p.text.includes("Net Pay:")) boost += 0.1;
    if (wantsEarnings && p.text.includes("| Earnings:")) boost += 0.1;
    if (wantsDeductions && p.text.includes("| Deductions:")) boost += 0.1;
    return { ...p, score: Math.min(1, p.score + boost) };
  }).sort((a, b) => b.score - a.score);

  return scored.slice(0, limit);
}
