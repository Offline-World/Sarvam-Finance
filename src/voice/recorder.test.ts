import { afterEach, describe, expect, it, vi } from "vitest";
import { recordingToText, recordingType } from "./recorder";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.6.1 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/159.0.0.0 Mobile/15E148 Safari/604.1";
const MAC_SAFARI = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.6 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36";
const FIREFOX = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:150.0) Gecko/20100101 Firefox/150.0";
const both = () => true;

describe("choosing what to record in", () => {
  it.each([["Safari on an iPhone", IPHONE], ["Chrome on an iPhone", IPHONE_CHROME], ["Safari on a Mac or iPad", MAC_SAFARI]])(
    "records MP4 in %s, even when it says it can record WebM", (_, browser) => {
      expect(recordingType(browser, both)).toBe("audio/mp4");
    });
  it.each([["Android", ANDROID], ["Windows", WINDOWS], ["Firefox", FIREFOX]])("keeps WebM on %s", (_, browser) => {
    expect(recordingType(browser, both)).toBe("audio/webm");
  });
  it("uses the other one, or the browser's own choice, when the first isn't supported", () => {
    expect(recordingType(IPHONE, (type) => type === "audio/webm")).toBe("audio/webm");
    expect(recordingType(ANDROID, (type) => type === "audio/mp4")).toBe("audio/mp4");
    expect(recordingType(IPHONE, () => false)).toBeUndefined();
  });
});

describe("a recording with nothing in it", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("is reported as not heard without being sent", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await expect(recordingToText(new Blob(["12345"], { type: "audio/webm" }), "en")).rejects.toMatchObject({ code: "notHeard", canRetry: true });
    expect(fetch).not.toHaveBeenCalled();
  });
});
