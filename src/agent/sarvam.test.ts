import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { completeWithSarvam } from "./sarvam";

vi.mock("server-only", () => ({}));

const request = {
  model: "sarvam-105b",
  messages: [{ role: "user", content: "Reply with one word: ready." }],
  reasoning_effort: "none",
  temperature: 0,
  max_tokens: 32,
} satisfies Parameters<typeof completeWithSarvam>[0];

const context = { turnId: "smoke-test", step: "connection", promptVersion: "1" };

function stubSarvam(fetch: ReturnType<typeof vi.fn>) {
  vi.stubEnv("SARVAM_API_KEY", randomUUID());
  vi.stubGlobal("fetch", fetch);
}

function rateLimit(retryAfter = "0") {
  return Response.json({ error: { message: "Rate limited" } }, {
    status: 429,
    headers: { "Retry-After": retryAfter },
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Sarvam connection", () => {
  it("retries a 429 once and returns the v2 completion", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(rateLimit()).mockResolvedValueOnce(Response.json({
      choices: [{ finish_reason: "stop", message: { role: "assistant", content: "ready" } }],
    }));
    stubSarvam(fetch);

    const response = await completeWithSarvam(request, context);

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(String(fetch.mock.calls[0][0])).toBe("https://api.sarvam.ai/v2/chat/completions");
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({
      model: "sarvam-105b", reasoning_effort: "none", max_tokens: 32, stream: false,
    });
    expect(response.choices[0].message.content).toBe("ready");
  });

  it("stops after the second 429", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(rateLimit()).mockResolvedValueOnce(rateLimit());
    stubSarvam(fetch);

    await expect(completeWithSarvam(request, context))
      .rejects.toMatchObject({ statusCode: 429 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("preserves a 429 when Retry-After exceeds the time budget", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(rateLimit("20"));
    stubSarvam(fetch);

    await expect(completeWithSarvam(request, context))
      .rejects.toMatchObject({ statusCode: 429 });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("only waits as long as it was told to", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(rateLimit("5"));
    stubSarvam(fetch);

    await expect(completeWithSarvam(request, { ...context, maxWaitMs: 4_000 }))
      .rejects.toMatchObject({ statusCode: 429 });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("does not retry an authorization error", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({ error: { message: "Forbidden" } }, { status: 403 }));
    stubSarvam(fetch);

    await expect(completeWithSarvam(request, context))
      .rejects.toMatchObject({ statusCode: 403 });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("counts nothing for a refused request, and everything when it can't be sure", async () => {
    const settle = vi.fn(async () => {});
    const paid = { ...context, maxWaitMs: 500, reserve: async () => settle };
    stubSarvam(vi.fn().mockResolvedValueOnce(rateLimit("5")).mockResolvedValueOnce(Response.json({}, { status: 503 })));

    await expect(completeWithSarvam(request, paid)).rejects.toMatchObject({ statusCode: 429 });
    expect(settle).toHaveBeenCalledExactlyOnceWith(0);
    await expect(completeWithSarvam(request, paid)).rejects.toMatchObject({ statusCode: 503 });
    expect(settle).toHaveBeenCalledOnce();
  });
});

it.runIf(process.env.SARVAM_LIVE_SMOKE === "1")("gets a live 105B reply", async () => {
  const response = await completeWithSarvam(request, context);
  const choice = response.choices[0];

  expect(choice.finish_reason).toBe("stop");
  expect(choice.message.content).toMatch(/\bready\b/i);
  console.info("Sarvam live smoke reply:", choice.message.content);
}, 15_000);
