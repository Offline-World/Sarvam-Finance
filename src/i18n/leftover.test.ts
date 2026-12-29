import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { shownApp } from "../components/app/sample-names";
import { sampleApp } from "../components/app/store";
import { formatDate, loadText, translate, type TextKey } from "./index";
import { LANGUAGES, type Language } from "./languages";
import ownNames from "./own-names.json";
import { sampleQuestions } from "./questions";
import { SHOWN_ROLES } from "../lib/money/roles";
import { en } from "./en";
import { guide } from "./guide";

const others = LANGUAGES.filter((language) => language !== "en");
/** Names, and short forms that people write in English letters in every language. */
const KEPT = /PennyFlow|Sarvam|Saaras|Bulbul|Gemma|DeepSeek|English|Claude|MCP|PDF|JPG|PNG|EMIs?|UPI|\bAI|\bIT\b|OTP|PIN|PAN|GST(IN)?|TDS|E?PF|HRA|\bMB\b|\{\w+\}/g;
const english = (text: string) => text.replace(KEPT, "").match(/[A-Za-z]{2,}/g) ?? [];

describe.each(others)("%s", (language) => {
  it("has no English words left in the screens or the suggested questions", async () => {
    await loadText(language);
    const keys = [...Object.keys(en), ...Object.keys(guide)] as TextKey[];
    const left = keys.filter((key) => english(translate(language, key)).length > 0);
    expect(left).toEqual([]);
    expect(SHOWN_ROLES.flatMap((role) => sampleQuestions(role, language)).filter((question) => english(question).length > 0)).toEqual([]);
  });

  it("has all of Privacy and Terms, with the same buttons named", () => {
    const read = (code: Language) => JSON.parse(readFileSync(`src/i18n/legal/${code}.json`, "utf8")) as Record<"privacy" | "terms", { heading: string; text: string[] }[]>;
    const shape = (code: Language) => (["privacy", "terms"] as const).map((page) => read(code)[page].map(({ text }) => text.map((one) => one.match(/\{\w+\}/g) ?? [])));
    expect(shape(language)).toEqual(shape("en"));
    for (const { heading, text } of [...read(language).privacy, ...read(language).terms])
      for (const one of [heading, ...text]) expect(english(one)).toEqual([]);
  });

  it("writes every day and month in its own words, even where the browser can't", () => {
    for (let day = 1; day <= 12; day++) {
      const date = `2027-${String(day).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      for (const options of [{ weekday: "long", day: "numeric", month: "long" }, { weekday: "short" }, { month: "short" }, { month: "long", year: "numeric" }] as const)
        expect(formatDate(date, language, options)).not.toMatch(/[A-Za-z]/);
    }
  });

  it("knows the names we fill in, so they can follow the language", async () => {
    await loadText(language);
    for (const [key, names] of Object.entries(ownNames)) expect(names).toContain(translate(language, key as TextKey));
  });
});

it("shows a filled-in name in the language used now, whichever it was saved in", async () => {
  await Promise.all(others.map(loadText));
  const app = sampleApp("me");
  for (const saved of LANGUAGES)
    for (const now of LANGUAGES) {
      const recurring = [{ ...app.core.recurring[0], name: translate(saved, "ownSalary") }, { ...app.core.recurring[1], name: "Netflix" }];
      const shown = shownApp({ ...app, mode: "own", language: now, core: { ...app.core, recurring } });
      expect(shown.core.recurring.map(({ name }) => name)).toEqual([translate(now, "ownSalary"), "Netflix"]);
    }
});
