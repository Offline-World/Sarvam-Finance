import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../app/api/agent/speak/route";
import { spendingLimit } from "../agent/live";
import { formatMoney } from "../i18n/format";
import { LANGUAGES } from "../i18n/languages";
import { signAnswer } from "./answers";
import { speak } from "./speak";
import { spokenText } from "./spokenText";

vi.mock("server-only", () => ({}));

const ask = (body: unknown) => POST(new Request("http://localhost", { method: "POST", body: JSON.stringify(body) }));
const mp3 = Buffer.from("sound").toString("base64");

beforeEach(() => {
  vi.stubEnv("SARVAM_API_KEY", randomUUID());
  vi.stubEnv("SARVAM_DEMO_LIVE", "1");
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("words for reading aloud", () => {
  it("never leaves a minus sign for Sarvam to skip", () => {
    for (const language of LANGUAGES) {
      const spoken = spokenText(`x ${formatMoney(-18_560, language)} y`, language);
      expect(spoken).not.toMatch(/[-−–]/);
      expect(spoken).toMatch(/^x,? \S+ ₹?18,560/);
    }
    expect(spokenText("−₹500", "en")).toBe("minus ₹500");
  });
  it("says రూపాయలు in Telugu, with the right form before an ending", () => {
    expect(spokenText("నెలకు ₹3,700 కట్టాలి.", "te")).toBe("నెలకు 3,700 రూపాయలు కట్టాలి.");
    expect(spokenText("₹60,000కి కొనవచ్చు", "te")).toBe("60,000 రూపాయలకి కొనవచ్చు");
    expect(spokenText("₹9,780 వరకు ఖర్చు చేయొచ్చు", "te")).toBe("9,780 రూపాయల వరకు ఖర్చు చేయొచ్చు");
    expect(spokenText("బ్యాలెన్స్ -₹18,560.", "te")).toBe("బ్యాలెన్స్, మైనస్ 18,560 రూపాయలు.");
  });
  it("marks pauses in Telugu only", () => {
    expect(spokenText("సరే. కానీ ఒకవేళ ఫోన్ కొంటే మాత్రం, ఫిబ్రవరి 5 రోజు మీ బ్యాలెన్స్ తగ్గుతుంది.", "te"))
      .toBe("సరే. కానీ... ఒకవేళ ఫోన్ కొంటే మాత్రం, ఫిబ్రవరి 5 రోజు, మీ బ్యాలెన్స్ తగ్గుతుంది.");
    expect(spokenText("5 రోజులు ఆలస్యం", "te")).toBe("5 రోజులు ఆలస్యం");
    expect(spokenText("But wait.", "en")).toBe("But wait.");
  });
  it("leaves dates and other hyphens alone", () => {
    expect(spokenText("In-hand pay, 5-10 days", "en")).toBe("In-hand pay, 5-10 days");
  });
});

describe("speaking", () => {
  it("returns MP3 audio for an answer we signed", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ audios: [mp3] }));
    vi.stubGlobal("fetch", fetch);
    const response = await ask({ speech: signAnswer({ answer: "సరే.", language: "te" }) });
    expect(response.headers.get("content-type")).toBe("audio/mpeg");
    expect(await response.text()).toBe("sound");
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({
      language_code: "te-IN", model: "bulbul:v4-flash", speaker: "ritu_hi_banking", output_audio_codec: "mp3",
    });
  });
  it("spends nothing on changed, old or unsigned answers", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const speech = signAnswer({ answer: "Hello", language: "en" });
    const [, signature] = speech.split(".");
    const changed = Buffer.from(JSON.stringify({ answer: "Mine", language: "en", expires: Date.now() + 1e9 })).toString("base64url");
    expect((await ask({ speech: `${changed}.${signature}` })).status).toBe(404);
    expect((await ask({ speech: "Read this" })).status).toBe(404);
    vi.setSystemTime(Date.now() + 25 * 60 * 60 * 1_000);
    expect((await ask({ speech })).status).toBe(404);
    expect((await ask({ text: "Read this" })).status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("spends nothing when live calls are off or the limit is reached", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const speech = signAnswer({ answer: "Hello", language: "en" });
    writeFileSync(process.env.SARVAM_LEDGER!, JSON.stringify({ rupees: spendingLimit() }));
    const reached = await ask({ speech });
    expect([reached.status, await reached.json()]).toEqual([503, { code: "unavailable", canRetry: false }]);
    vi.stubEnv("SARVAM_DEMO_LIVE", "");
    expect((await ask({ speech })).status).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("reports an empty reply instead of playing nothing", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ audios: [] })));
    await expect(speak("Hello", "en")).rejects.toMatchObject({ code: "general", canRetry: true });
  });
});
