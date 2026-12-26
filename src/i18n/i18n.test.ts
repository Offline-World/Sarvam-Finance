import { SarvamAI } from "sarvamai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { en } from "./en";
import { formatDate, formatMoney } from "./format";
import { hi } from "./hi";
import { fromSarvamCode, LANGUAGES, toSarvamCode } from "./languages";
import { MESSAGES, type MessageKey } from "./messages";
import { te } from "./te";
import { translate } from "./translate";

afterEach(() => vi.restoreAllMocks());

describe("Sarvam language codes", () => {
  it("are all accepted by the services we use", () => {
    const accepted = (codes: Record<string, string>) => new Set(Object.values(codes));
    for (const language of LANGUAGES) {
      const standard = toSarvamCode(language, "standard");
      expect(accepted(SarvamAI.SpeechToTextLanguage)).toContain(standard);
      expect(accepted(SarvamAI.TextToSpeechLanguage)).toContain(standard);
      expect(accepted(SarvamAI.TranslateTargetLanguage)).toContain(standard);
      expect(accepted(SarvamAI.DictateLanguageCode)).toContain(toSarvamCode(language, "realtime"));
    }
  });
  it("convert back, including both Odia codes", () => {
    for (const language of LANGUAGES) {
      expect(fromSarvamCode(toSarvamCode(language, "standard"))).toBe(language);
      expect(fromSarvamCode(toSarvamCode(language, "realtime"))).toBe(language);
    }
    expect(fromSarvamCode("ur-IN")).toBeNull();
  });
});

describe("formats", () => {
  it("use Indian commas and 0-9 digits in every language", () => {
    for (const language of LANGUAGES) {
      expect(formatMoney(1_40_000, language)).toBe("₹1,40,000");
      expect(formatDate("2026-12-25", language)).toMatch(/^(25 \D+|\D+ 25)$/);
    }
  });
  it("handle negatives, rounding and bad amounts", () => {
    expect(formatMoney(-18_560, "en")).toBe("-₹18,560");
    expect(formatMoney(-0.4, "en")).toBe("₹0");
    expect(formatMoney(1_00_00_000, "te")).toBe("₹1,00,00,000");
    expect(() => formatMoney(NaN, "en")).toThrow("Not an amount");
  });
  it("write dates in the chosen language", () => {
    expect(formatDate("2026-12-25", "hi")).toBe("25 दिसंबर");
    expect(formatDate("2026-12-25", "te")).toBe("డిసెంబర్ 25");
    expect(formatDate("2027-02-05", "te", { year: true })).toBe("ఫిబ్రవరి 5, 2027");
    expect(formatDate("2028-02-29", "en", { year: true })).toBe("29 February 2028");
  });
  it("reject dates that don't exist", () => {
    for (const date of ["2027-02-30", "2027-13-01", "25-12-2026", ""]) expect(() => formatDate(date, "en")).toThrow("No such");
  });
});

describe("screen text", () => {
  const slots = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(([slot]) => slot).sort();

  it("keeps the same slots as English and is never blank", () => {
    for (const messages of Object.values(MESSAGES)) {
      for (const [key, text] of Object.entries(messages)) {
        expect(text.trim(), key).not.toBe("");
        expect(slots(text), key).toEqual(slots(MESSAGES.en[key as MessageKey]));
      }
    }
  });
  it("covers every screen in Hindi and Telugu", () => {
    for (const texts of [hi, te]) {
      expect(Object.keys(en).filter((key) => !(key in texts))).toEqual([]);
      for (const [key, text] of Object.entries(texts)) expect(slots(text), key).toEqual(slots(en[key as keyof typeof en]));
    }
  });
  it("fills slots and refuses to show an empty one", () => {
    expect(translate("te", "answer.spareToday", { amount: formatMoney(9_780, "te") }))
      .toBe("ఈరోజు మీరు ₹9,780 వరకు ఖర్చు చేయొచ్చు.");
    expect(() => translate("en", "answer.spareToday")).toThrow("{amount}");
  });
  it("shows English and logs once when a translation is missing", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(translate("ta", "action.save")).toBe("Save");
    expect(translate("ta", "action.save")).toBe("Save");
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
