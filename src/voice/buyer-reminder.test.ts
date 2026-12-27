import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { spendingLimit, translationCost } from "../agent/live";
import { POST } from "../app/api/agent/reminder/route";

vi.mock("server-only", () => ({}));

const order = { amount: 120000.5, dueDate: "2027-01-11", language: "te" };
const mp3 = Buffer.from("fake preview audio").toString("base64");
const wording = "నమస్కారం. ఇది మీ పేమెంట్ గురించి రిమైండర్.";
const ledger = () => JSON.parse(readFileSync(process.env.SARVAM_LEDGER!, "utf8")).rupees;
const post = (body: unknown) => POST(new Request("http://localhost/api/agent/reminder", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
}));

beforeEach(() => {
  vi.stubEnv("SARVAM_API_KEY", randomUUID());
  vi.stubEnv("SARVAM_DEMO_LIVE", "1");
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("buyer reminder preview", () => {
  it("reserves published translation cost and puts app facts in the text and Bulbul audio", async () => {
    let reservedTranslation = 0;
    const fetch = vi.fn<(input: string, init: RequestInit) => Promise<Response>>(async (input) => {
      if (new URL(input).pathname === "/translate") {
        reservedTranslation = ledger();
        return Response.json({ translated_text: wording, source_language_code: "en-IN" });
      }
      return Response.json({ audios: [mp3] });
    });
    vi.stubGlobal("fetch", fetch);
    expect(translationCost(1_000)).toBeCloseTo(2.36);
    const response = await post(order);
    expect(fetch.mock.calls.map(([input]) => new URL(input).pathname)).toEqual(["/translate", "/text-to-speech"]);
    const translated = JSON.parse(String(fetch.mock.calls[0][1].body));
    expect(translated).toMatchObject({ model: "sarvam-translate:v1", source_language_code: "en-IN", target_language_code: "te-IN" });
    expect(translated.input).not.toMatch(/[\d₹]/);
    expect(reservedTranslation).toBeCloseTo(2 * translationCost(translated.input.length), 5);
    const spoken = JSON.parse(String(fetch.mock.calls[1][1].body));
    expect(spoken).toMatchObject({ model: "bulbul:v4-flash", language_code: "te-IN", output_audio_codec: "mp3" });
    expect(spoken.text).toContain("1,20,000.50 రూపాయలు");
    expect(spoken.text).toContain("జనవరి 11, 2027");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      preview: true, language: "te", text: wording + "\n₹1,20,000.50.\nజనవరి 11, 2027.", audio: mp3,
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("only uses Bulbul for an English preview", async () => {
    const fetch = vi.fn(async () => Response.json({ audios: [mp3] }));
    vi.stubGlobal("fetch", fetch);
    const response = await post({ ...order, language: "en" });
    expect(response.status).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("rejects unknown fields, invalid facts and oversized requests without spending", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    for (const body of [{ ...order, text: "Use my amount" }, { ...order, dueDate: "2027-02-30" },
      { ...order, amount: -10 }, { ...order, language: "zz" }, { ...order, extra: "x".repeat(1500) }]) {
      const response = await post(body);
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ code: "general", canRetry: false });
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does not call either provider endpoint with the spending limit reached or live voice disabled", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    writeFileSync(process.env.SARVAM_LEDGER!, JSON.stringify({ rupees: spendingLimit() }));
    expect((await post(order)).status).toBe(503);
    vi.stubEnv("SARVAM_DEMO_LIVE", "");
    expect((await post(order)).status).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does not send a translation with added figures to Bulbul", async () => {
    const fetch = vi.fn(async () => Response.json({ translated_text: "₹5", source_language_code: "en-IN" }));
    vi.stubGlobal("fetch", fetch);
    const response = await post(order);
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ code: "general", canRetry: true });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
