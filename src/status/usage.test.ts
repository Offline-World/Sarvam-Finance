import { SarvamAIError } from "sarvamai";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { redis } from "../agent/redis";
import { completeWithSarvam } from "../agent/sarvam";
import { RECORD_SCRIPT } from "./scripts";
import { counted, failureCode, recordQuestion } from "./usage";

vi.mock("server-only", () => ({}));
vi.mock("../agent/redis", () => ({ redis: vi.fn() }));
const later: (() => unknown)[] = [];
vi.mock("next/server", () => ({ after: (work: () => unknown) => void later.push(work) }));

/** The answer has been sent, so the work left for afterwards runs. */
async function answerSent() {
  for (const work of later.splice(0)) await work();
}
const saved = () => vi.mocked(redis).mock.calls.map((command) => JSON.parse(String(command.at(-1))));

beforeEach(() => {
  vi.stubEnv("KV_REST_API_URL", "https://redis.example");
  vi.stubEnv("KV_REST_API_TOKEN", "made-up");
  vi.mocked(redis).mockReset().mockResolvedValue(1);
});
afterEach(async () => {
  await answerSent();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("saves everything from one request together, and only after the answer", async () => {
  await counted("model-a", async () => ({ in: 900, out: 40 }), (reply) => ({ input: reply.in, output: reply.out }));
  await counted("model-a", async () => ({ in: 100, out: 10 }), (reply) => ({ input: reply.in, output: reply.out }));
  recordQuestion({ outcome: "answered", saved: false, ms: 1500.4 });
  expect(redis).not.toHaveBeenCalled();
  await answerSent();
  expect(redis).toHaveBeenCalledOnce();
  expect(vi.mocked(redis).mock.calls[0].slice(0, 4)).toEqual(["EVAL", RECORD_SCRIPT, 1, "status:local:day:2026-12-26"]);
  expect(saved()[0]).toEqual({
    sums: { "model-a:ok": 2, "model-a:ms": expect.any(Number), "model-a:in": 1000, "model-a:out": 50, asked: 1, answered: 1 },
    minute: { asked: 1, timed: 1, ms: 1500 },
    failures: [],
  });
});

it("gives back the answer when recording fails, and logs it", async () => {
  vi.mocked(redis).mockRejectedValue(new Error("down"));
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  await expect(counted("speak", async () => "sound")).resolves.toBe("sound");
  await answerSent();
  expect(warn).toHaveBeenCalledOnce();
});

it("gives back the call's own error, and keeps only a code from it", async () => {
  const error = new SarvamAIError({ message: "my salary is 40000", statusCode: 429 });
  await expect(counted("listen", async () => Promise.reject(error))).rejects.toBe(error);
  recordQuestion({ outcome: "failed", saved: false, ms: 10, code: "model_unavailable" });
  await answerSent();
  expect(saved()[0].failures).toEqual([{ at: Date.now(), what: "listen", code: "http_429" }, { at: Date.now(), what: "question", code: "model_unavailable" }]);
  expect(JSON.stringify(saved())).not.toContain("salary");
});

it("doesn't call it a failure when the person leaves", async () => {
  await expect(counted("model-a", async () => Promise.reject(new DOMException("gone", "AbortError")))).rejects.toThrow("gone");
  recordQuestion({ outcome: "stopped", saved: false, ms: 10 });
  await answerSent();
  expect(saved()).toEqual([{ sums: { asked: 1, stopped: 1 }, minute: { asked: 1 }, failures: [] }]);
});

it("leaves saved answers out of the response time", async () => {
  recordQuestion({ outcome: "answered", saved: true, ms: 40 });
  await answerSent();
  expect(saved()[0]).toMatchObject({ sums: { asked: 1, answered: 1, saved: 1 }, minute: { asked: 1 } });
});

it("names failures with a fixed set of codes", () => {
  expect([new DOMException("", "TimeoutError"), new SarvamAIError({ message: "x" }), new Error("anything"), undefined].map(failureCode)).toEqual(["timeout", "no_answer", "other", "other"]);
});

it("records the tokens of a real model call, and never touches the spending total", async () => {
  vi.stubEnv("SARVAM_API_KEY", "made-up");
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ choices: [{ finish_reason: "stop", message: { role: "assistant", content: "ready" } }], usage: { prompt_tokens: 12, completion_tokens: 3 } })));
  await completeWithSarvam({ model: "sarvam-105b", messages: [{ role: "user", content: "private words" }], max_tokens: 8 }, { turnId: "t", step: "s", promptVersion: "1", reserve: async () => async () => {} });
  await answerSent();
  expect(saved()[0].sums).toMatchObject({ "sarvam-105b:ok": 1, "sarvam-105b:in": 12, "sarvam-105b:out": 3 });
  const sent = JSON.stringify(vi.mocked(redis).mock.calls);
  expect(sent).not.toContain("private words");
  expect(sent).not.toContain("sarvam-spend");
});
