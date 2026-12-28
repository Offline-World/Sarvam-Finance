import { writeFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { redis } from "./redis";
import { BudgetError, dictateCost, listeningCost, mostTokenCost, openPurse, readingCost, reserve, speakingCost, spendingLimit, tokenCost } from "./live";

vi.mock("server-only", () => ({}));
vi.mock("./redis", () => ({ redis: vi.fn() }));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("the limit on one laptop", () => {
  it("includes GST in each price", () => {
    expect(tokenCost("deepseekv4.1-flash-1214", 1_000_000, 0)).toBeCloseTo(16.52);
    expect(tokenCost("sarvam-105b", 0, 1_000_000)).toBeCloseTo(29.5);
    expect(listeningCost(60)).toBeCloseTo(0.5782);
    expect(dictateCost(60)).toBeCloseTo(0.59);
    expect(speakingCost("bulbul:v4-flash", 1_000)).toBeCloseTo(2.36);
    expect(() => tokenCost("new-model", 1, 1)).toThrow("No price");
  });
  it("counts Telugu by its bytes, so the estimate is never too low", () => {
    expect(mostTokenCost("sarvam-105b", "తె", 0)).toBeCloseTo(tokenCost("sarvam-105b", 8, 0));
  });
  it("sets aside the most a request can cost, then keeps the real cost", async () => {
    const settle = await reserve(70);
    await expect(reserve(6)).rejects.toThrow("could cost");
    await settle(1);
    await expect(reserve(74)).resolves.toBeTypeOf("function");
  });
  it("keeps the full amount when a request never reports its cost", async () => {
    await reserve(67);
    await expect(reserve(9)).rejects.toThrow("could cost");
  });
  it("stops once ₹75 is reached", async () => {
    expect(spendingLimit()).toBe(75);
    writeFileSync(process.env.SARVAM_LEDGER!, '{"rupees":75}');
    await expect(reserve(0.01)).rejects.toThrow("₹75.00 of ₹75 is used");
  });
  it("refuses once the known prices run out", async () => {
    vi.setSystemTime(new Date("2027-01-31T18:29:00Z")); // 11:59 PM in India
    await expect(reserve(0.01)).resolves.toBeTypeOf("function");
    vi.setSystemTime(new Date("2027-01-31T18:31:00Z"));
    await expect(reserve(0.01)).rejects.toThrow("2027");
  });
  it("counts text at double from 1 January in India, and leaves speech alone", async () => {
    const costs = () => [tokenCost("deepseekv4.1-flash-1214", 1_000_000, 0), tokenCost("sarvam-105b", 0, 1_000_000), listeningCost(60), speakingCost("bulbul:v4-flash", 1_000), readingCost(1)];
    vi.setSystemTime(new Date("2026-12-31T18:29:00Z"));
    const [deepseek, sarvam, ...others] = costs();
    vi.setSystemTime(new Date("2026-12-31T18:31:00Z"));
    expect(costs()).toEqual([deepseek * 2, sarvam * 2, ...others]);
    vi.setSystemTime(new Date("2027-01-05T06:00:00Z"));
    await expect(reserve(0.01)).resolves.toBeTypeOf("function");
  });
  it("refuses instead of starting from zero when the record is damaged", async () => {
    writeFileSync(process.env.SARVAM_LEDGER!, '{"rupees":"none"}');
    await expect(reserve(0.01)).rejects.toThrow(BudgetError);
  });
});

describe("saying that the limit was reached", () => {
  const flag = async (work: () => unknown) => {
    const error = await Promise.resolve().then(work).then(() => null, (reason: unknown) => reason);
    expect(error).toBeInstanceOf(BudgetError);
    return (error as BudgetError).limitReached;
  };

  it("is true on a laptop and on the live site", async () => {
    writeFileSync(process.env.SARVAM_LEDGER!, '{"rupees":75}');
    expect(await flag(() => reserve(0.01))).toBe(true);
    vi.stubEnv("VERCEL", "1");
    vi.mocked(redis).mockResolvedValue(["300", 0]);
    expect(await flag(() => reserve(0.01))).toBe(true);
  });
  it("is false for every other reason, and keeps the cause", async () => {
    expect(await flag(() => tokenCost("new-model", 1, 1))).toBe(false);
    expect(await flag(() => speakingCost("new-voice", 1))).toBe(false);
    const purse = await openPurse(1);
    expect(await flag(() => purse.reserve(2))).toBe(false);
    vi.stubEnv("VERCEL", "1");
    const down = new Error("down");
    vi.mocked(redis).mockRejectedValue(down);
    expect(await flag(() => reserve(0.01))).toBe(false);
    await expect(reserve(0.01)).rejects.toMatchObject({ cause: down });
    vi.setSystemTime(new Date("2027-02-01T06:00:00Z"));
    expect(await flag(() => reserve(0.01))).toBe(false);
  });
});

describe("the shared total on hosted servers", () => {
  /** Follows the same rules as the script in spending.ts, which itself was checked on the real database. */
  function store(rupees: number) {
    const shared = { rupees };
    vi.stubEnv("VERCEL", "1");
    vi.mocked(redis).mockImplementation(async (...command) => {
      const [amount, limit] = command.slice(-2);
      if (limit !== "" && shared.rupees + Number(amount) > Number(limit)) return [String(shared.rupees), 0];
      shared.rupees = Math.max(0, shared.rupees + Number(amount));
      return [String(shared.rupees), 1];
    });
    return shared;
  }

  it("counts every request, then keeps the real cost", async () => {
    const shared = store(0);
    const settled = await Promise.all([1, 2, 3].map((cost) => reserve(cost)));
    expect(shared.rupees).toBe(6);
    await settled[2](0.5);
    expect(shared.rupees).toBe(3.5);
  });
  it("lets only one of two requests have the last of the credit", async () => {
    const shared = store(295);
    const results = await Promise.allSettled([reserve(4), reserve(4)]);
    expect(results.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(shared.rupees).toBe(299);
  });
  it("stops once ₹300 is reached", async () => {
    store(300);
    await expect(reserve(0.01)).rejects.toThrow("₹300.00 of ₹300 is used");
  });
  it.each([["is down", new Error("down")], ["has no total", new Error("The spending total is missing")]])("refuses when the database %s", async (_, error) => {
    vi.stubEnv("VERCEL", "1");
    vi.mocked(redis).mockRejectedValue(error);
    await expect(reserve(0.01)).rejects.toThrow(BudgetError);
  });
  it("refuses when the reply isn't a total", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.mocked(redis).mockResolvedValue(null);
    await expect(reserve(0.01)).rejects.toThrow(BudgetError);
  });
  it("still gives the answer when the real cost can't be recorded", async () => {
    store(0);
    const settle = await reserve(1);
    vi.mocked(redis).mockRejectedValue(new Error("down"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await settle(0.1);
    expect(warn).toHaveBeenCalledOnce();
  });
});
