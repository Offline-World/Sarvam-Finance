import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dictateCost } from "../agent/live";
import { POST } from "../app/api/agent/tell/route";
import { RULES } from "../components/priya/told";
import { tell } from "./tell";

vi.mock("server-only", () => ({}));

const audio = new Blob(["sound"], { type: "audio/webm;codecs=opus" });
const said = "జీతం 45,000. అద్దె 10,000.";
/** A reply in the shape sarvamai 1.1.25 documents. */
const reply = (output: object | undefined, transcript = said) =>
  Response.json({ request_id: "1", model: "dictate-v1-2026-11-04", transcript, text: transcript, language_code: "te-IN", corrections: [], degraded: null, usage: { audio_duration_s: 9, words: 4 }, output });
const json = (value: object) => ({ text: JSON.stringify(value), degraded: null, usage: {} });
const stubFetch = (response: Response) => {
  const fetch = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetch);
  return fetch;
};
const spent = () => JSON.parse(readFileSync(process.env.SARVAM_LEDGER!, "utf8")).rupees;

beforeEach(() => {
  vi.stubEnv("SARVAM_API_KEY", randomUUID());
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("telling Priya everything", () => {
  it("sends the installed SDK's request with every option Sarvam needs, and counts 30 seconds", async () => {
    const fetch = stubFetch(reply(json({ pay: 45_000, rent: 10_000 })));
    expect(await tell(audio, "te")).toEqual({ text: said, answers: { pay: 45_000, rent: 10_000 } });
    const [url, init] = fetch.mock.calls[0];
    expect([String(url), init.method]).toEqual(["https://api.sarvam.ai/v2/dictate", "POST"]);
    const body = await new Response(init.body, { headers: init.headers }).formData();
    expect(Object.fromEntries([...body].filter(([name]) => name !== "file"))).toEqual({ language_code: "te-IN", style: '{"preset":"none"}', output_rules: RULES });
    expect((body.get("file") as File).type).toBe("audio/webm");
    expect(spent()).toBeCloseTo(dictateCost(30));
  });
  it.each([
    ["a reply marked as degraded", { ...json({ pay: 45_000 }), degraded: "llm_timeout" }],
    ["no output", undefined],
    ["an output that isn't JSON", { text: "Salary: 45,000", degraded: null, usage: {} }],
  ])("falls back to the questions after %s", async (_, output) => {
    stubFetch(reply(output));
    await expect(tell(audio, "te")).rejects.toMatchObject({ code: "general" });
  });
  it("says so when nothing was heard", async () => {
    stubFetch(reply(json({}), " "));
    await expect(tell(audio, "te")).rejects.toMatchObject({ code: "notHeard", canRetry: true });
  });
  it("isn't sent twice when Sarvam fails, and hides Sarvam's error", async () => {
    const fetch = stubFetch(Response.json({ error: { message: "bad" } }, { status: 503 }));
    await expect(tell(audio, "te")).rejects.toMatchObject({ code: "general" });
    expect(fetch).toHaveBeenCalledOnce();
  });
  it("spends nothing when live calls are off", async () => {
    vi.stubEnv("SARVAM_DEMO_LIVE", "");
    const fetch = stubFetch(reply(undefined));
    const form = new FormData();
    form.set("audio", audio);
    form.set("language", "te");
    const response = await POST(new Request("http://localhost", { method: "POST", body: form }));
    expect([response.status, await response.json()]).toEqual([503, { code: "unavailable", canRetry: false }]);
    expect(fetch).not.toHaveBeenCalled();
  });
});
