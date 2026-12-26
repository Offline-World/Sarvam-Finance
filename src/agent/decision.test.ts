import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { decideTool } from "./decision";

vi.mock("server-only", () => ({}));

const primary = "deepseekv4.1-flash-1214";
const tool = { kind: "tool", tool: "plan_break", arguments: { amount: 120_000, type: "emergency" } };
const clarification = { kind: "clarify", message: "What was the quoted upfront payment?" };
const response = (content: string, finishReason = "stop") => Response.json({
  choices: [{ finish_reason: finishReason, message: { role: "assistant", content } }],
});
const reply = (decision: unknown) => response(JSON.stringify(decision));
const prism = () => Response.json({
  answers: { route: { type: "choice", probabilities: { plan_break: 0.99, clarify: 0.01 } } },
});
const failure = (status: number, headers?: HeadersInit) =>
  Response.json({ error: { message: "Mocked provider error" } }, { status, headers });

const input = {
  turnId: "preview-turn",
  text: "I have a ₹1.2 lakh hospital bill today",
  referenceDate: "2026-12-26",
  language: "en",
  tools: [{ name: "plan_break", description: "Estimate funding for an unplanned payment.", inputSchema: { type: "object" } }],
  validateArguments: (_name: string, args: Record<string, unknown>) =>
    "allowReserve" in args ? "Permission arguments are not allowed." : undefined,
};

function stubSarvam(...responses: Response[]) {
  const fetch = vi.fn().mockRejectedValue(new Error("Unexpected provider request"));
  for (const item of responses) fetch.mockResolvedValueOnce(item);
  vi.stubEnv("SARVAM_API_KEY", randomUUID());
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

function sent(fetch: ReturnType<typeof stubSarvam>, index: number) {
  const [url, init] = fetch.mock.calls[index];
  return { url: String(url), body: JSON.parse(init.body) };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("tool decision gates", () => {
  it("preserves Telugu address and formatting in the model instructions", async () => {
    const fetch = stubSarvam(reply(clarification));
    await decideTool({ ...input, language: "te" });
    const prompt = sent(fetch, 0).body.messages[0].content;
    for (const term of ["మీరు", "ఫోన్", "బ్యాలెన్స్", "EMI", "₹9,780", "ఫిబ్రవరి 5"]) expect(prompt).toContain(term);
  });
  it("accepts one checked Flash decision without a fallback call", async () => {
    const fetch = stubSarvam(reply(tool));
    await expect(decideTool(input)).resolves.toEqual(tool);
    expect(fetch).toHaveBeenCalledOnce();
    expect(sent(fetch, 0).body).toMatchObject({
      model: primary,
      reasoning_effort: "none",
      response_format: { type: "json_object" },
    });
  });

  it("keeps a missing-input question on the original path", async () => {
    const fetch = stubSarvam(reply(clarification));
    await expect(decideTool(input)).resolves.toEqual(clarification);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("feeds a tool argument violation to Flash once", async () => {
    const fetch = stubSarvam(reply({ ...tool, arguments: { allowReserve: true } }), reply(clarification));
    await expect(decideTool(input)).resolves.toEqual(clarification);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(sent(fetch, 1).body.messages[0].content).toContain("Permission arguments are not allowed.");
  });

  it("bounds two malformed replies to one Prism rank and one high-reasoning fallback", async () => {
    const fetch = stubSarvam(response("", "length"), reply({ ...tool, tool: "save_expense" }), prism(), reply(tool));
    await expect(decideTool(input)).resolves.toEqual(tool);
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(sent(fetch, 2)).toMatchObject({
      url: "https://api.sarvam.ai/v2/systemone",
      body: { model: "sarvam-prism", questions: { route: { type: "choice" } } },
    });
    expect(sent(fetch, 3).body).toMatchObject({ model: "sarvam-105b", reasoning_effort: "high" });
    expect(sent(fetch, 3).body.messages[0].content).toContain("Advisory Prism ranking: plan_break, clarify");
  });

  it("uses fallback on a transient primary failure without nested HTTP retries", async () => {
    const fetch = stubSarvam(failure(503), prism(), reply(tool));
    await expect(decideTool(input)).resolves.toEqual(tool);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(sent(fetch, 1).body.model).toBe("sarvam-prism");
  });

  it("keeps the enabled catalog if advisory ranking is temporarily unavailable", async () => {
    const fetch = stubSarvam(failure(502), failure(503), reply(tool));
    await expect(decideTool(input)).resolves.toEqual(tool);
    expect(sent(fetch, 2).body.messages[0].content).not.toContain("Advisory Prism ranking:");
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("checks the fallback's arguments against the same gate", async () => {
    const fetch = stubSarvam(failure(503), prism(), reply({ ...tool, arguments: { allowReserve: true } }));
    await expect(decideTool(input)).rejects.toMatchObject({ name: "DecisionError", retryable: true });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("preserves an account or auth failure without more requests", async () => {
    const fetch = stubSarvam(failure(403));
    await expect(decideTool(input)).rejects.toMatchObject({ name: "DecisionError", retryable: false });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("does not bypass a content filter with fallback", async () => {
    const fetch = stubSarvam(response("", "content_filter"));
    await expect(decideTool(input)).resolves.toMatchObject({ kind: "unsupported" });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("honors Retry-After when it exceeds the whole turn budget", async () => {
    const fetch = stubSarvam(failure(429, { "Retry-After": "30" }));
    await expect(decideTool(input)).rejects.toMatchObject({ name: "DecisionError", retryable: true });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("makes no provider request for an aborted turn", async () => {
    const fetch = stubSarvam();
    await expect(decideTool({ ...input, signal: AbortSignal.abort() }))
      .rejects.toMatchObject({ name: "DecisionError", retryable: false });
    expect(fetch).not.toHaveBeenCalled();
  });
});
