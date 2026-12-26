import { writeFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { listeningCost, mostTokenCost, reserve, speakingCost, tokenCost } from "./live";

vi.mock("server-only", () => ({}));
afterEach(() => vi.unstubAllEnvs());

describe("the ₹20 test limit", () => {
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
  it("sets aside the most a request can cost, then keeps the real cost", () => {
    const settle = reserve(15);
    expect(() => reserve(6)).toThrow("could cost");
    settle(1);
    expect(() => reserve(19)).not.toThrow();
  });
  it("keeps the full amount when a request never reports its cost", () => {
    reserve(12);
    expect(() => reserve(9)).toThrow("could cost");
  });
  it("adds what was spent before this counter existed", () => {
    vi.stubEnv("SARVAM_SPENT_RUPEES", "19.5");
    expect(() => reserve(1)).toThrow("could cost");
  });
  it.each([undefined, "", "abc", "-1"])("refuses when earlier spending is %j", (value) => {
    vi.stubEnv("SARVAM_SPENT_RUPEES", value);
    expect(() => reserve(0.01)).toThrow("SARVAM_SPENT_RUPEES");
  });
  it("refuses on a hosted server, and once the known prices run out", () => {
    vi.stubEnv("VERCEL", "1");
    expect(() => reserve(0.01)).toThrow("shared spending counter");
    vi.unstubAllEnvs();
    vi.setSystemTime(new Date("2026-12-31T18:31:00Z"));
    expect(() => reserve(0.01)).toThrow("2027");
  });
  it("refuses instead of starting from zero when the record is damaged", () => {
    writeFileSync(process.env.SARVAM_LEDGER!, '{"rupees":"none"}');
    expect(() => reserve(0.01)).toThrow("can't be read");
  });
});
