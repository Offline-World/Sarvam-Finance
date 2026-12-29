import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readAnswer, signAnswer } from "@/voice/answers";
import { POST } from "./route";

vi.mock("server-only", () => ({}));
const post = (body: unknown) => POST(new Request("http://localhost/api/agent/translate", { method: "POST", body: JSON.stringify(body) }));
const answers = (translated_text: string) => vi.stubGlobal("fetch", vi.fn(async () => Response.json({ translated_text, source_language_code: "en-IN" })));

beforeEach(() => {
  vi.stubEnv("SARVAM_API_KEY", randomUUID());
  vi.stubEnv("SARVAM_DEMO_LIVE", "1");
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const text = "You have ₹5,000 left.";
it("signs the translation of our own answer, and of nothing else", async () => {
  answers("आपके पास ₹5,000 बचे हैं।");
  const ours = await (await post({ text, from: "en", to: "hi", speech: signAnswer({ answer: text, language: "en" }) })).json();
  expect(readAnswer(ours.speech)).toEqual({ answer: ours.text, language: "hi" });
  const other = signAnswer({ answer: "Something else", language: "en" });
  for (const speech of [undefined, "made.up", other]) expect(await (await post({ text, from: "en", to: "hi", speech })).json()).toEqual({ text: ours.text });
});

it("sends nothing back when an amount changed", async () => {
  answers("आपके पास ₹50,000 बचे हैं।");
  expect(await (await post({ text, from: "en", to: "hi" })).json()).toEqual({ text: null });
});

it("is off with the rest of the AI, and checks what it is sent", async () => {
  expect((await post({ text, from: "en", to: "fr" })).status).toBe(400);
  vi.stubEnv("SARVAM_DEMO_LIVE", "0");
  expect((await post({ text, from: "en", to: "hi" })).status).toBe(503);
});
