import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../app/api/agent/listen/route";
import { MESSAGES } from "../i18n/messages";
import { listen } from "./listen";

vi.mock("server-only", () => ({}));

const audio = new Blob(["sound"], { type: "audio/webm;codecs=opus" });
const reply = (transcript: string, language_code: string | null) => Response.json({ request_id: "1", transcript, language_code });
const stubFetch = (...replies: Response[]) => {
  const fetch = vi.fn();
  replies.forEach((response) => fetch.mockResolvedValueOnce(response));
  vi.stubGlobal("fetch", fetch);
  return fetch;
};
/** The multipart body Sarvam would receive. */
const sent = async (fetch: ReturnType<typeof vi.fn>, call: number) =>
  new Response(fetch.mock.calls[call][1].body, { headers: fetch.mock.calls[call][1].headers }).text();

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

describe("listening", () => {
  it("detects the language and sends a type Sarvam accepts", async () => {
    const fetch = stubFetch(reply("मुझे 2500 रुपये चाहिए", "hi-IN"));
    expect(await listen(audio, "te")).toEqual({ text: "मुझे 2500 रुपये चाहिए", detectedLanguage: "hi" });
    const body = await sent(fetch, 0);
    expect(body).toContain("unknown");
    expect(body).toContain("audio/webm");
    expect(body).not.toContain("codecs");
  });
  it("uses the chosen language when it detects one we don't support", async () => {
    const fetch = stubFetch(reply("مجھے", "ur-IN"), reply("मुझे", "hi-IN"));
    expect(await listen(audio, "hi")).toEqual({ text: "मुझे", detectedLanguage: null });
    expect(await sent(fetch, 1)).toContain("hi-IN");
  });
  it("says so when nothing was heard, without asking twice", async () => {
    const fetch = stubFetch(reply(" ", null));
    await expect(listen(audio, "te")).rejects.toMatchObject({ code: "notHeard", canRetry: true });
    expect(fetch).toHaveBeenCalledOnce();
  });
  it("hides Sarvam's own errors behind our codes", async () => {
    stubFetch(Response.json({ error: { message: "bad" } }, { status: 400 }));
    await expect(listen(audio, "te")).rejects.toMatchObject({ code: "general" });
  });
  it("logs why Sarvam refused a recording", async () => {
    stubFetch(Response.json({ error: { code: "invalid_request_error", message: "The audio is empty" } }, { status: 400, headers: { "X-Request-Id": "r-1" } }));
    await expect(listen(audio, "te")).rejects.toMatchObject({ code: "general" });
    expect(console.warn).toHaveBeenCalledWith("Sarvam speech to text failed",
      expect.objectContaining({ status: 400, code: "invalid_request_error", reason: "The audio is empty", requestId: "r-1" }));
  });
  it("still logs an error that has no reason in it", async () => {
    stubFetch(new Response("Bad gateway", { status: 400 }));
    await expect(listen(audio, "te")).rejects.toMatchObject({ code: "general" });
    expect(console.warn).toHaveBeenCalledWith("Sarvam speech to text failed", expect.objectContaining({ status: 400, reason: undefined }));
  });
  it("never sends Sarvam a recording with nothing in it", async () => {
    vi.stubEnv("SARVAM_DEMO_LIVE", "1");
    const fetch = stubFetch();
    const form = new FormData();
    form.set("audio", new Blob(["12345"], { type: "audio/webm" }));
    form.set("language", "te");
    const response = await POST(new Request("http://localhost", { method: "POST", body: form }));
    expect([response.status, await response.json()]).toEqual([422, { code: "notHeard", canRetry: true }]);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("spends nothing when live calls are off", async () => {
    vi.stubEnv("SARVAM_DEMO_LIVE", "");
    const fetch = stubFetch();
    const form = new FormData();
    form.set("audio", audio);
    form.set("language", "te");
    const response = await POST(new Request("http://localhost", { method: "POST", body: form }));
    expect([response.status, await response.json()]).toEqual([503, { code: "unavailable", canRetry: false }]);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("has screen text for every error code", () => {
    for (const code of ["general", "offline", "tooManyRequests", "notHeard", "audioTooLong", "microphoneBlocked", "unavailable"] as const)
      expect(MESSAGES.te![`error.${code}`]).toBeTruthy();
  });
});
