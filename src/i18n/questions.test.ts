import { describe, expect, it } from "vitest";
import { en } from "./en";
import { hi } from "./hi";
import { LANGUAGES } from "./languages";
import { sampleQuestions } from "./questions";
import { te } from "./te";
import { SHOWN_ROLES } from "../lib/money/roles";

const written = [
  { language: "en", text: en, script: /[a-z]/i },
  { language: "hi", text: hi, script: /[\u0900-\u097F]/ },
  { language: "te", text: te, script: /[\u0C00-\u0C7F]/ },
] as const;

describe("suggested questions", () => {
  it.each(written)("gives each role its own list in $language", ({ language, script }) => {
    const all = SHOWN_ROLES.flatMap((role) => sampleQuestions(role, language));
    expect(new Set(all).size).toBe(all.length);
    for (const question of all) {
      expect(question).toMatch(script);
      expect(question).not.toMatch(/\?{2}|\uFFFD/);
    }
    for (const role of ["delivery", "business"] as const) {
      expect(sampleQuestions(role, language).length).toBeGreaterThanOrEqual(5);
      expect(sampleQuestions(role, language).length).toBeLessThanOrEqual(6);
    }
  });

  it.each(written)("asks the home page's questions in $language", ({ language, text }) => {
    expect(sampleQuestions("delivery", language)).toContain(text.homeAskDelivery);
    expect(sampleQuestions("business", language)).toContain(text.homeAskBusiness);
  });

  it("includes the demo questions", () => {
    expect(sampleQuestions("delivery", "en")).toContain("Can I buy something for ₹500 today?");
    expect(sampleQuestions("business", "en")).toEqual(
      expect.arrayContaining(["Does payroll clear if the buyer pays Monday?", "What can I pay the supplier now?"]),
    );
  });

  it("has a full list in each of the other languages", () => {
    for (const language of LANGUAGES.filter((code) => code !== "en"))
      for (const role of SHOWN_ROLES) {
        const own = sampleQuestions(role, language);
        expect(own.length).toBeGreaterThanOrEqual(5);
        for (const question of own) expect(question).toMatch(/[\u0900-\u0D7F]/);
      }
  });
});
