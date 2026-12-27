import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { redis } from "../agent/redis";
import { POST } from "../app/api/pulse/route";
import { PULSE_SCRIPT } from "./scripts";

vi.mock("server-only", () => ({}));
vi.mock("../agent/redis", () => ({ redis: vi.fn() }));

const SITE = "https://pennyflow.example";
const good = { id: "0123456789abcdef0123456789abcdef", page: "ask", role: "me", view: true };

function pulse(body: unknown, headers: Record<string, string | null> = {}) {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  const all = { origin: SITE, host: "pennyflow.example", "content-length": String(Buffer.byteLength(text)), ...headers };
  const given = Object.entries(all).filter((header): header is [string, string] => header[1] !== null);
  // A plain object, because Request drops headers that only a browser or a server may set.
  return { headers: new Headers(given), json: async () => JSON.parse(text) } as unknown as Request;
}

beforeEach(() => {
  vi.stubEnv("KV_REST_API_URL", "https://redis.example");
  vi.stubEnv("KV_REST_API_TOKEN", "made-up");
  vi.mocked(redis).mockReset().mockResolvedValue(1);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("saves a visit with one call, in keys of its own", async () => {
  expect((await POST(pulse(good))).status).toBe(204);
  expect(redis).toHaveBeenCalledOnce();
  const [command, script, keys, tabs, day, ...values] = vi.mocked(redis).mock.calls[0];
  expect([command, script, keys, tabs, day]).toEqual(["EVAL", PULSE_SCRIPT, 2, "status:local:tabs", "status:local:day:2026-12-26"]);
  expect(values.slice(2, 6)).toEqual([good.id, "ask", "me", 1]);
  // Tabs are forgotten after 90 seconds and days after 14 days.
  expect(values.slice(6, 8)).toEqual([90, 14 * 86_400]);
});

it.each([
  ["an unknown page", { ...good, page: "admin" }, {}, 400],
  ["an unknown role", { ...good, role: "family" }, {}, 400],
  ["an ID that could hold words", { ...good, id: "rahul@example.com" }, {}, 400],
  ["anything extra", { ...good, amount: 500 }, {}, 400],
  ["text that isn't JSON", "hello", {}, 400],
  ["a big body", { ...good, id: "a".repeat(500) }, {}, 413],
  ["a body without a length", good, { "content-length": null }, 411],
  ["another site", good, { origin: "https://evil.example" }, 403],
  ["no origin", good, { origin: null }, 403],
  ["a hidden origin", good, { origin: "null" }, 403],
  ["Do Not Track, without saying so", good, { dnt: "1" }, 204],
  ["Global Privacy Control, without saying so", good, { "sec-gpc": "1" }, 204],
])("refuses %s", async (_, body, headers, status) => {
  expect((await POST(pulse(body, headers))).status).toBe(status);
  expect(redis).not.toHaveBeenCalled();
});

it("answers as usual when Redis is down, and logs it", async () => {
  vi.mocked(redis).mockRejectedValue(new Error("down"));
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  expect((await POST(pulse(good))).status).toBe(204);
  await vi.waitFor(() => expect(warn).toHaveBeenCalledOnce());
});

it("does nothing without a database", async () => {
  vi.stubEnv("KV_REST_API_URL", "");
  expect((await POST(pulse(good))).status).toBe(204);
  expect(redis).not.toHaveBeenCalled();
});

it("stops asking Redis for the rest of a full minute, and of a full day", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const calls = async (reply: number) => {
    vi.mocked(redis).mockClear().mockResolvedValue(reply);
    await POST(pulse(good));
    await POST(pulse(good));
    return vi.mocked(redis).mock.calls.length;
  };
  expect(await calls(0)).toBe(1);
  vi.setSystemTime(new Date("2026-12-26T06:01:00Z"));
  expect(await calls(-1)).toBe(1);
  vi.setSystemTime(new Date("2026-12-26T18:31:00Z")); // After midnight in India
  expect(await calls(1)).toBe(2);
});
