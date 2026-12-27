import type { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { redis } from "../agent/redis";
import { GET } from "../app/api/status/route";
import { proxy } from "../proxy";
import type { Status } from "./shared";

vi.mock("server-only", () => ({}));
vi.mock("../agent/redis", () => ({ redis: vi.fn() }));

const KEY = "a-long-made-up-key-for-tests";
const NOW = Date.parse("2026-12-26T06:00:00Z");
const minute = NOW / 60_000;
const store = new Map<string, string>();
let address = 0;
/** Each test asks from its own address, because wrong keys are remembered. */
const ask = (key?: string, from = `test-${address}`) => GET(new Request("https://pennyflow.example/api/status", { headers: { "x-real-ip": from, ...(key && { "x-status-key": key }) } }));
const read = async () => (await (await ask(KEY)).json()) as Status;

beforeEach(() => {
  address++;
  store.clear();
  vi.stubEnv("STATUS_KEY", KEY);
  vi.stubEnv("KV_REST_API_URL", "https://redis.example");
  vi.stubEnv("KV_REST_API_TOKEN", "made-up");
  vi.mocked(redis).mockReset().mockImplementation(async (command, ...keys) => {
    if (command !== "MGET") throw new Error(`The status page must only read, not ${command}`);
    return keys.map((key) => store.get(String(key)) ?? null);
  });
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ result: { tools: [{}, {}] } })));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the key", () => {
  it.each([["missing", undefined], ["empty", ""], ["short", "fifteen-letters"], ["short with spaces", "   short-key         "]])("answers 404 for the page and the figures when it is %s on the server", async (_, key) => {
    vi.stubEnv("STATUS_KEY", key);
    expect((await ask(key || KEY)).status).toBe(404);
    expect(proxy({ url: "https://pennyflow.example/status" } as NextRequest).headers.get("x-middleware-rewrite")).toBe("https://pennyflow.example/no-such-page");
    expect(redis).not.toHaveBeenCalled();
  });
  it("lets the page through when it is long enough", () => {
    const { headers } = proxy({ url: "https://pennyflow.example/status" } as NextRequest);
    expect(headers.get("x-middleware-next")).toBe("1");
    expect(headers.get("x-robots-tag")).toContain("noindex");
  });
  it("gives nothing for a wrong one or none", async () => {
    for (const key of ["wrong", `${KEY}x`, undefined]) {
      const response = await ask(key);
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ code: "wrong" });
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
    expect(redis).not.toHaveBeenCalled();
  });
  it("makes an address wait after ten wrong ones, and nobody else", async () => {
    for (let i = 0; i < 10; i++) expect((await ask("wrong")).status).toBe(401);
    expect((await ask(KEY)).status).toBe(429);
    expect((await ask(KEY, "the-owner")).status).toBe(200);
    vi.setSystemTime(NOW + 11 * 60_000);
    expect((await ask(KEY)).status).toBe(200);
  });
  it("never sends the key back, and the answer isn't kept anywhere", async () => {
    const response = await ask(KEY);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).not.toContain(KEY);
  });
});

describe("the figures", () => {
  const model = "deepseekv4.1-flash-1214";
  beforeEach(() => {
    store.set("sarvam-spend", "87.5");
    store.set("status:local:tabs", JSON.stringify({ waiting: 0, open: {
      a: [NOW / 1_000 + 30, "home", "me"], b: [NOW / 1_000 + 60, "home", "me"], c: [NOW / 1_000 + 5, "dispatch", "business"], old: [NOW / 1_000 - 1, "plan", "me"],
    } }));
    store.set("status:local:day:2026-12-26", JSON.stringify({
      pulses: 20, records: 3,
      sums: { views: 9, "views:home": 9, asked: 3, answered: 2, failed: 1, [`${model}:ok`]: 4, [`${model}:in`]: 1_000_000, [`${model}:out`]: 0, "listen:ok": 2, "listen:ms": 3_000 },
      minutes: { [minute]: { views: 2, asked: 2, timed: 2, ms: 3_000 }, [minute - 59]: { views: 1 }, [minute - 60]: { views: 50 } },
      failures: [{ at: NOW - 5, what: model, code: "http_429" }],
    }));
    store.set("status:local:day:2026-12-25", JSON.stringify({ sums: { views: 30, [`${model}:in`]: 500 }, minutes: {}, failures: [{ at: NOW - 9e7, what: "question", code: "budget_reached" }] }));
  });

  it("come from Redis in one read, with the spending total only read", async () => {
    const { counts, limit, checks } = await read();
    expect(redis).toHaveBeenCalledOnce();
    expect(checks.redis.ok).toBe(true);
    expect({ spent: counts!.spent, limit }).toEqual({ spent: 87.5, limit: 300 });
    expect(counts!.open).toBe(3);
    expect(counts!.tabs).toEqual([{ page: "home", role: "me", tabs: 2 }, { page: "dispatch", role: "business", tabs: 1 }]);
    expect(counts!.questions).toEqual({ asked: 3, answered: 2, failed: 1, stopped: 0, saved: 0 });
    expect(counts!.models).toEqual([{ model, answered: 4, failed: 0, input: 1_000_000, output: 0, rupees: expect.closeTo(16.52), tokensAllDays: 1_000_500 }]);
    expect(counts!.calls[0]).toEqual({ call: "listen", answered: 2, failed: 0, seconds: 1.5, allDays: 2 });
    expect(counts!.failures.map(({ code }) => code)).toEqual(["http_429", "budget_reached"]);
  });
  it("cover the last 60 minutes and 14 days, with a gap where nothing was measured", async () => {
    const { minutes, days } = (await read()).counts!;
    expect(minutes).toHaveLength(60);
    expect(minutes[0]).toMatchObject({ views: 1, seconds: null });
    expect(minutes[59]).toEqual({ at: NOW, views: 2, asked: 2, seconds: 1.5 });
    expect(days).toHaveLength(14);
    expect(days.slice(-2).map(({ date, views }) => [date, views])).toEqual([["2026-12-25", 30], ["2026-12-26", 9]]);
  });
  it("include the minutes from before midnight", async () => {
    vi.setSystemTime(new Date("2026-12-26T18:30:00Z"));
    const at = Date.now() / 60_000;
    store.set("status:local:day:2026-12-26", JSON.stringify({ sums: {}, minutes: { [at - 1]: { views: 4 } } }));
    store.set("status:local:day:2026-12-27", JSON.stringify({ sums: { views: 1 }, minutes: { [at]: { views: 1 } } }));
    expect((await read()).counts!.minutes.slice(-2).map(({ views }) => views)).toEqual([4, 1]);
  });
  it("say when the day's most was reached, and when the total is missing", async () => {
    store.clear();
    store.set("status:local:day:2026-12-26", JSON.stringify({ pulses: 2_500, records: 1_500, sums: {}, minutes: {} }));
    expect((await read()).counts).toMatchObject({ spent: null, full: { visits: true, ai: true }, open: 0 });
  });
  it.each(["{", '{"sums":{"views":"many"},"minutes":{}}'])("are missing, not zero, when a record is damaged: %s", async (text) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    store.set("status:local:day:2026-12-26", text);
    const { counts, checks } = await read();
    expect(counts).toBeNull();
    expect(checks.redis.ok).toBe(false);
  });
  it("are missing, with the reason, without a database", async () => {
    vi.stubEnv("KV_REST_API_URL", "");
    const { counts, checks } = await read();
    expect(counts).toBeNull();
    expect(checks.redis).toMatchObject({ ok: false, detail: expect.stringContaining("isn't connected") });
  });
});

it("checks the MCP server at most once a minute, and reports a bad answer", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.setSystemTime(NOW + 86_400_000);
  const fetch = vi.fn(async () => new Response(null, { status: 500 }));
  vi.stubGlobal("fetch", fetch);
  expect((await read()).checks.mcp.ok).toBe(false);
  await read();
  expect(fetch).toHaveBeenCalledOnce();
  vi.setSystemTime(NOW + 86_461_000);
  await read();
  expect(fetch).toHaveBeenCalledTimes(2);
});
