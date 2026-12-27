import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { formatDate, formatMoney } from "@/i18n/format";
import { comparePurchase } from "@/lib/money/purchase";
import { SAMPLE_TODAY, sampleState } from "@/lib/money/sample";
import { EXAMPLE_REQUEST, EXAMPLES, exampleFor } from "./example";

const options = comparePurchase(sampleState(SAMPLE_TODAY), EXAMPLE_REQUEST);
const asked = options.find(({ kind }) => kind === "onDate")!;

it.each(["en", "hi", "te"] as const)("says what the engine says, with a recording to match: %s", (language) => {
  const { question, answer } = EXAMPLES[language];
  const day = formatDate(EXAMPLE_REQUEST.payOn!, language);
  expect(question).toContain(day);
  expect(question).toContain(formatMoney(EXAMPLE_REQUEST.price, language));
  expect(asked.safe && options[0].safe).toBe(true);
  expect(answer).toContain(day);
  // Both goals slip by the same number of days, and by none on the best day.
  expect(new Set(asked.goalDelays.map(({ days }) => days)).size).toBe(1);
  expect(answer).toContain(` ${asked.goalDelays[0].days} `);
  expect(options[0].goalDelays.every(({ days }) => days === 0)).toBe(true);
  expect(answer).toContain(formatDate(options[0].payments[0].date, language, { year: true }));
  expect(existsSync(`public/voice/example-${language}.mp3`)).toBe(true);
});

it("uses English for a language that has no recording", () => {
  expect(exampleFor("ta").language).toBe("en");
});
