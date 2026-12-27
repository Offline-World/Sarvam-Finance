import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "./route";

vi.mock("server-only", () => ({}));

const sure = { confidence: 0.95 };
const pdf = async (pages = 1) => {
  const document = await PDFDocument.create();
  for (let i = 0; i < pages; i++) document.addPage();
  return new File([new Uint8Array(await document.save())], "Asha delivery.pdf", { type: "application/pdf" });
};
const send = async (file: File | string | null, ...kinds: string[]) => {
  const form = new FormData();
  if (file) form.set("file", file);
  for (const kind of kinds) form.append("kind", kind);
  const response = await POST(new Request("http://localhost/api/documents/business", { method: "POST", body: form }));
  return { status: response.status, body: await response.json() };
};
const spent = () => (existsSync(process.env.SARVAM_LEDGER!) ? (JSON.parse(readFileSync(process.env.SARVAM_LEDGER!, "utf8")).rupees as number) : 0);

/** Stands in for Sarvam, so nothing leaves this computer. */
const sarvam = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const finds = (result: object, annotations: object = {}) =>
  sarvam.mockImplementation(async (url) =>
    Response.json(url.endsWith("/results") ? { result, annotations, usage: { pages_succeeded: 1 } } : { job_id: "j1", status: "completed" }),
  );
beforeEach(() => {
  vi.stubEnv("SARVAM_DEMO_LIVE", "1");
  vi.stubEnv("SARVAM_API_KEY", randomUUID());
  vi.stubGlobal("fetch", sarvam);
  for (const level of ["info", "warn", "error"] as const) vi.spyOn(console, level).mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  sarvam.mockReset();
});

it("reads each kind with its own reader, marks the doubtful field and counts one page", async () => {
  finds({ orderNumber: "204", signed: true }, { orderNumber: sure, signed: { confidence: 0.4 } });
  expect(await send(await pdf(), "delivery_proof")).toEqual({
    status: 200,
    body: { kind: "delivery_proof", orderNumber: "204", invoiceNumber: null, receivedOn: null, signed: true, unsure: ["signed"] },
  });
  expect(spent()).toBeCloseTo(1.18);
  finds({ orderNumber: "204", total: 1_20_000 }, { orderNumber: sure, total: sure });
  expect((await send(await pdf(), "invoice")).body).toMatchObject({ kind: "invoice", total: 1_20_000, unsure: [] });
  expect((await send(await pdf(), "purchase_order")).body).toMatchObject({ kind: "purchase_order", daysToPay: null });
});

it("reads a weekly payout statement, and refuses one with nothing on it", async () => {
  finds({ netPayout: 3_700, weekStart: "2026-12-22" }, { netPayout: sure, weekStart: sure });
  expect(await send(await pdf(), "payout_statement")).toMatchObject({
    status: 200,
    body: { kind: "payout_statement", netPayout: 3_700, weekStart: "2026-12-22", payoutDate: null, unsure: [] },
  });
  finds({});
  expect(await send(await pdf(), "payout_statement")).toEqual({ status: 422, body: { code: "not_payslip" } });
});

it("never sends Sarvam the file's real name", async () => {
  finds({ orderNumber: "204" });
  await send(await pdf(), "invoice");
  expect(((sarvam.mock.calls[0][1].body as FormData).get("file") as File).name).toBe("paper.pdf");
});

it.each([
  ["no kind", []],
  ["an empty kind", [""]],
  ["a payslip", ["payslip"]],
  ["another case", ["Invoice"]],
  ["a name every object has", ["constructor"]],
  ["two kinds", ["invoice", "delivery_proof"]],
])("refuses %s without paying for it", async (_, kinds) => {
  expect(await send(await pdf(), ...kinds)).toEqual({ status: 422, body: { code: "unreadable" } });
  expect(sarvam).not.toHaveBeenCalled();
  expect(spent()).toBe(0);
});

it.each([
  ["a missing file", async () => null, 422, "unreadable"],
  ["text instead of a file", async () => "hello", 422, "unreadable"],
  ["a long PDF", () => pdf(4), 422, "too_many_pages"],
  ["a broken PDF", async () => new File(["%PDF-1.4 nothing"], "a.pdf", { type: "application/pdf" }), 422, "unreadable"],
  ["another file type", async () => new File(["hello"], "a.txt", { type: "text/plain" }), 422, "unsupported_type"],
  ["a huge file", async () => new File([new Uint8Array(4_000_001)], "a.png", { type: "image/png" }), 413, "too_large"],
])("refuses %s without paying for it", async (_, file, status, code) => {
  expect(await send(await file(), "delivery_proof")).toEqual({ status, body: { code } });
  expect(sarvam).not.toHaveBeenCalled();
  expect(spent()).toBe(0);
});

it("sends nothing when AI is off or the limit is near", async () => {
  const { reserve } = await import("@/agent/live");
  await reserve(74);
  expect(await send(await pdf(), "invoice")).toEqual({ status: 503, body: { code: "unavailable" } });
  vi.stubEnv("SARVAM_DEMO_LIVE", "");
  expect(await send(await pdf(), "invoice")).toEqual({ status: 503, body: { code: "unavailable" } });
  expect(sarvam).not.toHaveBeenCalled();
});

it("says so when nothing was found, and costs nothing when Sarvam refuses", async () => {
  finds({ signed: false });
  expect(await send(await pdf(), "delivery_proof")).toEqual({ status: 422, body: { code: "not_payslip" } });
  const before = spent();
  sarvam.mockImplementation(async () => new Response(null, { status: 400 }));
  expect(await send(await pdf(), "delivery_proof")).toEqual({ status: 502, body: { code: "failed" } });
  expect(spent()).toBeCloseTo(before);
});
