import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/documents/payslip/route";
import { figureAsked, monthNamed, yearNamed } from "./payslip-figures";

vi.mock("server-only", () => ({}));

const leaf = (confidence = 0.95) => ({ confidence, sources: [{ page_num: 1 }] });
const result = {
  payPeriod: "October 2026", payDate: "30/10/2026", grossPay: 92_500, totalDeductions: 9_430, netPay: 83_070,
  earnings: [{ label: "Basic", amount: 46_250 }, { label: "House Rent Allowance", amount: 18_500 }],
  deductions: [{ label: "Provident Fund", amount: 1_800 }, { label: "Income Tax", amount: 7_430 }],
};
const annotations = {
  payPeriod: leaf(), payDate: leaf(), grossPay: leaf(), totalDeductions: leaf(), netPay: leaf(),
  earnings: [{ amount: leaf() }, { amount: leaf(0.4) }], deductions: [{ amount: leaf() }, { amount: leaf() }],
};
const pdf = async (pages: number) => {
  const document = await PDFDocument.create();
  for (let i = 0; i < pages; i++) document.addPage();
  return new File([new Uint8Array(await document.save())], "Asha payslip.pdf", { type: "application/pdf" });
};
const send = async (file: File) => {
  const form = new FormData();
  form.set("file", file);
  const response = await POST(new Request("http://localhost/api/documents/payslip", { method: "POST", body: form }));
  return { status: response.status, body: await response.json() };
};
const spent = () => JSON.parse(readFileSync(process.env.SARVAM_LEDGER!, "utf8")).rupees as number;

const sarvam = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
beforeEach(() => {
  vi.stubEnv("SARVAM_DEMO_LIVE", "1");
  vi.stubEnv("SARVAM_API_KEY", randomUUID());
  vi.stubGlobal("fetch", sarvam);
  vi.spyOn(console, "info").mockImplementation(() => {});
  sarvam.mockImplementation(async (url) =>
    Response.json(url.endsWith("/results") ? { result, annotations, usage: { pages_succeeded: 1 } } : { job_id: "j1", status: "completed" }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  sarvam.mockReset();
});

it("reads the figures, marks the doubtful one and counts one page", async () => {
  expect(await send(await pdf(1))).toEqual({
    status: 200,
    body: {
      kind: "payslip", year: null,
      figures: { netPay: 83_070, grossPay: 92_500, totalDeductions: 9_430, basic: 46_250, hra: 18_500, epf_employee: 1_800, tds: 7_430 },
      paidOn: "2026-10-30", month: "2026-10", unsure: ["hra"],
    },
  });
  expect(spent()).toBeCloseTo(1.18);
});

it("reads a tax return, and never mistakes its yearly salary for monthly pay", async () => {
  const tax = {
    documentKind: "tax_return", financialYear: "2025-26", yearSalary: 9_50_000, otherIncome: 18_000,
    taxableIncome: 8_93_000, taxTotal: 46_072, taxPaid: 48_500, refund: "₹2,428", grossPay: 9_50_000,
  };
  sarvam.mockImplementation(async (url) =>
    Response.json(url.endsWith("/results") ? { result: tax, annotations: { refund: leaf(0.4), taxTotal: leaf(), taxPaid: leaf(), yearSalary: leaf(), otherIncome: leaf(), taxableIncome: leaf() } } : { job_id: "j1", status: "completed" }));
  expect(await send(await pdf(1))).toEqual({
    status: 200,
    body: {
      kind: "tax", year: "2025-26", month: null, paidOn: null, unsure: ["refund"],
      figures: { yearSalary: 9_50_000, otherIncome: 18_000, taxableIncome: 8_93_000, taxTotal: 46_072, taxPaid: 48_500, refund: 2_428 },
    },
  });
});

it("never sends Sarvam the file's real name", async () => {
  await send(await pdf(1));
  expect(((sarvam.mock.calls[0][1].body as FormData).get("file") as File).name).toBe("paper.pdf");
});

it.each([
  ["a long PDF", () => pdf(4), 422, "too_many_pages"],
  ["a broken PDF", async () => new File(["%PDF-1.4 nothing"], "a.pdf", { type: "application/pdf" }), 422, "unreadable"],
  ["another file type", async () => new File(["hello"], "a.txt", { type: "text/plain" }), 422, "unsupported_type"],
  ["a huge file", async () => new File([new Uint8Array(4_000_001)], "a.png", { type: "image/png" }), 413, "too_large"],
])("refuses %s without paying for it", async (_, file, status, code) => {
  expect(await send(await file())).toEqual({ status, body: { code } });
  expect(sarvam).not.toHaveBeenCalled();
});

it("sends nothing when AI is off or the limit is near", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const { reserve } = await import("@/agent/live");
  await reserve(49);
  expect(await send(await pdf(1))).toEqual({ status: 503, body: { code: "unavailable" } });
  vi.stubEnv("SARVAM_DEMO_LIVE", "");
  expect((await send(await pdf(1))).status).toBe(503);
  expect(sarvam).not.toHaveBeenCalled();
});

it("says so when it isn't a payslip, and costs nothing when Sarvam refuses", async () => {
  sarvam.mockImplementation(async (url) => Response.json(url.endsWith("/results") ? { result: {}, annotations: {} } : { job_id: "j1", status: "completed" }));
  expect(await send(await pdf(1))).toEqual({ status: 422, body: { code: "not_payslip" } });
  const before = spent();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  sarvam.mockImplementation(async () => new Response(null, { status: 400 }));
  expect(await send(await pdf(1))).toEqual({ status: 502, body: { code: "failed" } });
  expect(spent()).toBeCloseTo(before);
});

it("finds the figure and the month in a question", () => {
  expect(figureAsked("How much income tax was cut?")).toBe("tds");
  expect(figureAsked("How much tax was deducted?")).toBe("tds");
  expect(figureAsked("How much professional tax was deducted?")).toBe("professional_tax");
  expect(figureAsked("मेरा मूल वेतन कितना है?")).toBe("basic");
  expect(figureAsked("What is my refund?")).toBe("refund");
  expect(figureAsked("What is my taxable income?")).toBe("taxableIncome");
  expect(figureAsked("How much tax did I pay?")).toBe("taxPaid");
  expect(figureAsked("What is my gross salary on my ITR?")).toBe("yearSalary");
  expect(yearNamed("Refund for 2025-26")).toBe("2025-26");
  expect(yearNamed("Net pay for 2026-11")).toBeUndefined();
  expect(monthNamed("TDS in December")).toBe("12");
  expect(monthNamed("How much may I spend?")).toBeUndefined();
});
