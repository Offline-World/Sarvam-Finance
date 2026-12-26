import { writeFileSync } from "node:fs";
import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BudgetError, listeningCost, mostTokenCost, reserve, speakingCost, tokenCost } from "./live";

vi.mock("server-only", () => ({}));
vi.mock("@vercel/blob", async (load) => ({ ...(await load<typeof import("@vercel/blob")>()), get: vi.fn(), put: vi.fn() }));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("the ₹50 limit", () => {
  it("includes GST in each price", () => {
    expect(tokenCost("deepseekv4.1-flash-1214", 1_000_000, 0)).toBeCloseTo(16.52);
    expect(tokenCost("sarvam-105b", 0, 1_000_000)).toBeCloseTo(29.5);
    expect(listeningCost(60)).toBeCloseTo(0.5782);
    expect(speakingCost("bulbul:v4-flash", 1_000)).toBeCloseTo(2.36);
    expect(() => tokenCost("new-model", 1, 1)).toThrow("No price");
  });
  it("counts Telugu by its bytes, so the estimate is never too low", () => {
    expect(mostTokenCost("sarvam-105b", "తె", 0)).toBeCloseTo(tokenCost("sarvam-105b", 8, 0));
  });
  it("sets aside the most a request can cost, then keeps the real cost", async () => {
    const settle = await reserve(45);
    await expect(reserve(6)).rejects.toThrow("could cost");
    await settle(1);
    await expect(reserve(49)).resolves.toBeTypeOf("function");
  });
  it("keeps the full amount when a request never reports its cost", async () => {
    await reserve(42);
    await expect(reserve(9)).rejects.toThrow("could cost");
  });
  it("refuses once the known prices run out", async () => {
    vi.setSystemTime(new Date("2026-12-31T18:31:00Z"));
    await expect(reserve(0.01)).rejects.toThrow("2027");
  });
  it("refuses instead of starting from zero when the record is damaged", async () => {
    writeFileSync(process.env.SARVAM_LEDGER!, '{"rupees":"none"}');
    await expect(reserve(0.01)).rejects.toThrow(BudgetError);
  });
});

describe("the shared total on hosted servers", () => {
  /** Blob storage with one file, which only accepts a write based on its latest version. */
  function store(rupees: number | null) {
    const file = { rupees, version: 1, writes: 0 };
    vi.stubEnv("VERCEL", "1");
    vi.mocked(get).mockImplementation(async () => file.rupees === null ? null : {
      statusCode: 200, stream: new Response(JSON.stringify({ rupees: file.rupees })).body, blob: { etag: String(file.version) },
    } as Awaited<ReturnType<typeof get>>);
    vi.mocked(put).mockImplementation(async (_, body, options) => {
      if (file.rupees !== null && !options.allowOverwrite) throw new Error("This blob already exists");
      if (file.rupees !== null && options.ifMatch !== String(file.version)) throw new BlobPreconditionFailedError();
      Object.assign(file, { rupees: JSON.parse(String(body)).rupees, version: file.version + 1, writes: file.writes + 1 });
      return {} as Awaited<ReturnType<typeof put>>;
    });
    return file;
  }

  it("counts every request when several servers write at once", async () => {
    const file = store(0);
    const settled = await Promise.all([1, 2, 3].map((cost) => reserve(cost)));
    expect(file.rupees).toBe(6);
    await settled[2](0.5);
    expect(file.rupees).toBe(3.5);
  });
  it("lets only one of two requests have the last of the credit", async () => {
    const file = store(45);
    const results = await Promise.allSettled([reserve(4), reserve(4)]);
    expect(results.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(file.rupees).toBe(49);
  });
  it("stops without writing once ₹50 is reached", async () => {
    const file = store(50);
    await expect(reserve(0.01)).rejects.toThrow("₹50.00 of ₹50 is used");
    expect(file.writes).toBe(0);
  });
  it("creates the total once, even when two servers start together", async () => {
    const file = store(null);
    await Promise.all([reserve(1), reserve(2)]);
    expect(file.rupees).toBe(3);
  });
  it("refuses when storage is down", async () => {
    store(0);
    vi.mocked(get).mockRejectedValue(new Error("down"));
    await expect(reserve(0.01)).rejects.toThrow(BudgetError);
  });
  it("still gives the answer when the real cost can't be recorded", async () => {
    store(0);
    const settle = await reserve(1);
    vi.mocked(get).mockRejectedValue(new Error("down"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await settle(0.1);
    expect(warn).toHaveBeenCalledOnce();
  });
});
