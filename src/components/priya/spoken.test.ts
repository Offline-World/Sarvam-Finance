import { describe, expect, it } from "vitest";
import { translate } from "@/i18n";
import { wordsOf, wordsSaid } from "@/voice/spoken-words";
import { sentence } from "./readback";
import { spokenRequest } from "./spoken-request";
import { sentenceNow, wordsShown } from "./spoken";

describe("words that appear as she says them", () => {
  // Where the pauses really are in her greeting, in seconds. A word may be up to a third of a second out.
  it.each([
    ["en", 5.42, [[1, 0.64], [3, 1.66], [6, 3.31]]], ["te", 5.4, [[1, 0.8], [3, 1.78], [6, 3.72]]], ["hi", 5.69, [[1, 1], [4, 1.92], [8, 3.86]]],
  ] as const)("keeps time with the recording: %s", (language, duration, starts) => {
    const text = translate(language, "priyaHello");
    for (const [word, at] of starts) {
      expect(wordsSaid(text, duration, at - 0.33)).toBeLessThanOrEqual(word);
      expect(wordsSaid(text, duration, at + 0.33)).toBeGreaterThan(word);
    }
    expect(wordsSaid(text, duration, duration)).toBe(wordsOf(text).length);
  });
  it("shows nothing while the length isn't known", () => {
    expect(wordsSaid("How much?", NaN, 0)).toBe(0);
    expect(wordsSaid("", 2, 1)).toBe(0);
  });
  it("hides what comes next, and shows everything once she stops", () => {
    const saying = { texts: ["Hello.", "How much?"], index: 0, words: 1 };
    expect([wordsShown("Hello.", saying), wordsShown("How much?", saying), wordsShown("Another line", saying)]).toEqual([1, 0, Infinity]);
    expect(wordsShown("Hello.", { ...saying, index: 1 })).toBe(Infinity);
    expect(wordsShown("How much?", null)).toBe(Infinity);
  });
  it("shows one sentence of the read-back at a time", () => {
    const text = "Your rent is ₹10,000. Is that right?";
    expect(sentenceNow(text, 4)).toEqual({ text: "Your rent is ₹10,000.", words: 4 });
    expect(sentenceNow(text, 5)).toEqual({ text: "Is that right?", words: 1 });
  });
  it("can say the opening question, and nothing of anyone's own", () => {
    expect(sentence({ kind: "tell", language: "te" })).toBe(translate("te", "priyaTell"));
    expect(spokenRequest.safeParse({ kind: "tell", language: "te", text: "Say this" }).success).toBe(false);
  });
});
