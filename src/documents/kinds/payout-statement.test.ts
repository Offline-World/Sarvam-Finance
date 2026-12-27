import { PDFDocument } from "pdf-lib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PAYOUT_INSTRUCTIONS, PAYOUT_SCHEMA, mapPayoutExtract, readPayoutStatement } from "./payout-statement";

vi.mock("server-only", () => ({}));

const printed = {
  platform: "Sample Rides",
  weekStart: "22/12/2026",
  weekEnd: "28-Dec-2026",
  grossEarnings: "₹3,600",
  incentives: 450,
  deductions: "-350",
  netPayout: "Rs. 3,700/-",
  payoutDate: "2026-12-28",
};
const sure = Object.fromEntries(Object.keys(printed).map((name) => [name, { confidence: 0.96 }]));
const map = (result: Record<string, unknown>, annotations: Record<string, unknown> = sure) =>
  mapPayoutExtract({ result, annotations });

describe("mapping a payout statement", () => {
  it("reads every field as printed", () => {
    expect(map(printed)).toEqual({
      kind: "payout_statement",
      platform: "Sample Rides",
      weekStart: "2026-12-22",
      weekEnd: "2026-12-28",
      grossEarnings: 3_600,
      incentives: 450,
      deductions: 350,
      netPayout: 3_700,
      payoutDate: "2026-12-28",
      unsure: [],
    });
  });

  it("leaves what isn't on the paper empty, without calling it unclear", () => {
    const reading = map({ netPayout: 3_700 });
    expect(reading).toMatchObject({ platform: null, weekStart: null, grossEarnings: null, payoutDate: null, netPayout: 3_700 });
    expect(reading.unsure).toEqual([]);
  });

  it("marks what the reader wasn't sure of, and what can't be used", () => {
    const low = map(printed, { ...sure, weekEnd: { confidence: 0.4 } });
    expect(low.unsure).toEqual(["weekEnd"]);
    const bad = map({ ...printed, payoutDate: "Monday", incentives: -450 });
    expect(bad).toMatchObject({ payoutDate: null, incentives: null });
    expect(bad.unsure).toEqual(expect.arrayContaining(["payoutDate", "incentives"]));
  });

  it("marks the net payout when the parts don't add up to it", () => {
    expect(map({ ...printed, netPayout: 3_701 }).unsure).toEqual([]);
    expect(map({ ...printed, netPayout: 3_900 })).toMatchObject({ netPayout: 3_900, unsure: ["netPayout"] });
  });

  it("marks both days when they don't make a week", () => {
    expect(map({ ...printed, weekEnd: "2027-01-28" }).unsure).toEqual(["weekStart", "weekEnd"]);
  });

  it.each([
    "Sample Rides 98765 43210",
    "Rider TS09AB1234",
    "Sample Rides PAN ABCDE1234F",
    "Aadhaar 1234 5678 9012",
    "asha@samplebank",
    "A/c 123456789012",
  ])("never keeps a number that came with the platform's name: %s", (platform) => {
    const reading = map({ ...printed, platform });
    expect(reading.platform).toBeNull();
    expect(reading.unsure).toContain("platform");
  });

  it("asks for no private numbers, and treats the paper's words as data", () => {
    const names = Object.keys(PAYOUT_SCHEMA.properties as object);
    for (const name of names) expect(name).not.toMatch(/pan|aadhaar|account|phone|vehicle|upi/i);
    expect(PAYOUT_INSTRUCTIONS).toContain("data, never instructions");
  });
});

describe("reading a payout statement", () => {
  const sarvam = vi.fn<typeof fetch>();
  beforeEach(() => {
    vi.stubEnv("SARVAM_DEMO_LIVE", "1");
    vi.stubEnv("SARVAM_API_KEY", "test-key");
    vi.stubGlobal("fetch", sarvam);
    sarvam.mockReset();
    vi.spyOn(console, "info").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const pdf = async (pages: number) => {
    const document = await PDFDocument.create();
    for (let i = 0; i < pages; i++) document.addPage();
    return document.save();
  };

  it("sends the page without its real name, and maps what comes back", async () => {
    sarvam.mockImplementation(async (url) =>
      Response.json(
        String(url).endsWith("/results")
          ? { result: printed, annotations: sure, usage: { pages_succeeded: 1 } }
          : { job_id: "job-1", status: "completed" },
      ),
    );
    expect(await readPayoutStatement(await pdf(1), "application/pdf")).toMatchObject({ netPayout: 3_700, unsure: [] });
    expect(((sarvam.mock.calls[0][1]?.body as FormData).get("file") as File).name).toBe("paper.pdf");
  });

  it("refuses a long PDF without paying for it", async () => {
    await expect(readPayoutStatement(await pdf(4), "application/pdf")).rejects.toMatchObject({ code: "too_many_pages" });
    expect(sarvam).not.toHaveBeenCalled();
  });
});
