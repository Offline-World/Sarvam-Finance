import { beforeAll, describe, expect, it, vi } from "vitest";
import { withSameNumbers } from "@/agent/numbers";
import { loadText, sampleQuestions, translate } from "@/i18n";
import { LANGUAGES } from "@/i18n/languages";
import { sampleApp, type Turn } from "../app/store";
import { moneyState } from "../app/plan";
import { answerInWords } from "./plan-question";
import { shownTurn } from "./use-shown-turns";

vi.mock("server-only", () => ({}));
beforeAll(async () => { await Promise.all(LANGUAGES.map(loadText)); });

const app = { role: "me", mode: "sample" } as const;
const state = moneyState(sampleApp("me"));
const turn = (more: Partial<Turn>): Turn => ({ id: "a", question: "Is my bike safe to buy?", mentions: [], state, language: "en", result: { tool: "message" }, ...more });

describe("a chat message after the page's language changes", () => {
  it("shows our own questions and buttons at once, in every language", () => {
    for (const from of LANGUAGES)
      for (const to of LANGUAGES) {
        const asked = shownTurn(turn({ question: sampleQuestions("me", from)[2], language: from }), app, to);
        expect([asked.turn.question, asked.question]).toEqual([sampleQuestions("me", to)[2], undefined]);
        const pressed = shownTurn(turn({ question: translate(from, "logExpense"), language: from }), app, to);
        expect([pressed.turn.question, pressed.question]).toEqual([translate(to, "logExpense"), undefined]);
      }
  });

  it("leaves the words alone in the language they were asked in", () => {
    const own = turn({ question: "నా బైక్ కొనొచ్చా?", reply: { text: "అవును.", language: "te", askedOn: "en" } });
    expect(shownTurn(own, app, "en")).toMatchObject({ turn: { question: own.question, reply: { text: "అవును." } } });
    expect(shownTurn(own, app, "en").question ?? shownTurn(own, app, "en").reply).toBeUndefined();
    expect(shownTurn(own, app, "hi")).toMatchObject({ question: true, reply: true });
  });

  it("uses a kept translation only for the answer it was made from", () => {
    const kept = { hi: { question: "क्या बाइक लूँ?", reply: { from: "Yes.", text: "हाँ, EMI पर।", speech: "signed" } } };
    const same = shownTurn(turn({ reply: { text: "Yes.", language: "en" }, translated: kept }), app, "hi");
    expect(same.turn).toMatchObject({ question: "क्या बाइक लूँ?", reply: { text: "हाँ, ईएमआई पर।", language: "hi", speech: "signed" } });
    expect(same.reply).toBeUndefined();
    expect(shownTurn(turn({ reply: { text: "No.", language: "en" }, translated: kept }), app, "hi").reply).toBe(true);
  });

  it("writes an answer that came without AI again from the same numbers", () => {
    const shop = moneyState(sampleApp("business"));
    const question = sampleQuestions("business", "en")[5];
    const english = answerInWords(question, { state: shop, language: "en", turns: [], mentioned: [] });
    const shown = shownTurn(turn({ question, state: shop, readBy: "words", ...english }), { role: "business", mode: "sample" }, "ta");
    expect(shown.reply).toBeUndefined();
    expect(shown.turn.reply!.text).toMatch(/[\u0B80-\u0BFF]/);
    expect(shown.turn.reply!.text).not.toMatch(/[A-Za-z]{2,}/);
  });
});

describe("the numbers in a translation", () => {
  const source = "By 1 February 2027 your balance would be -\u2060₹21,820, below your ₹5,000 minimum.";
  it("puts back a minus sign that was dropped", () => {
    expect(withSameNumbers(source, "1 फ़रवरी 2027 तक बैलेंस ₹21,820 होगा, ₹5,000 से कम।")).toContain("-₹21,820");
    expect(withSameNumbers(source, "1 फ़रवरी 2027 तक बैलेंस -₹21,820 होगा, ₹5,000 से कम।")).toBe("1 फ़रवरी 2027 तक बैलेंस -₹21,820 होगा, ₹5,000 से कम।");
  });
  it.each([
    ["an amount changed", "1 फ़रवरी 2027 तक बैलेंस -₹21,280 होगा, ₹5,000 से कम।"],
    ["an amount is missing", "1 फ़रवरी 2027 तक बैलेंस -₹21,820 होगा।"],
    ["the day changed", "2 फ़रवरी 2027 तक बैलेंस -₹21,820 होगा, ₹5,000 से कम।"],
    ["an amount was added", "1 फ़रवरी 2027 तक बैलेंस -₹21,820 होगा, ₹5,000 से कम, ₹900 और।"],
    ["a minus was added", "1 फ़रवरी 2027 तक बैलेंस -₹21,820 होगा, -₹5,000 से कम।"],
  ])("refuses it when %s", (_, translated) => expect(withSameNumbers(source, translated)).toBeNull());
  it("accepts an amount written in words with its unit", () => {
    expect(withSameNumbers("Can I buy a 40k bike in two months?", "আমি কি 2 মাসে 40 হাজার টাকার বাইক কিনতে পারি?")).not.toBeNull();
  });
});
