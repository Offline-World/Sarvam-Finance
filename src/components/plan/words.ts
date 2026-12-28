import { formatDate, type TextKey } from "@/i18n";
import type { ISODate } from "@/lib/money/dates";
import type { AppView } from "../app/use-app";

/** The made-up plan's long names, and what people call them in a sentence. */
const SHORT: [TextKey, TextKey][] = [
  ["nameLaptop", "planLaptop"],
  ["nameCar", "planCar"],
  ["trainBike", "planBike"],
  ["nameSupplier", "planSupplier"],
  ["namePayroll", "planSalaries"],
];

const ordinals = new Intl.PluralRules("en", { type: "ordinal" });
const ENDINGS: Partial<Record<Intl.LDMLPluralRule, string>> = { one: "st", two: "nd", few: "rd" };

/**
 * Names and dates as they are said in a sentence.
 * A name someone typed in is never changed, so it also gets none of the words that only fit a sample name.
 */
export function wordsFor({ app, t, language }: AppView) {
  const known = (name: string) =>
    app.mode === "sample" ? SHORT.find(([long]) => t(long) === name)?.[1] : undefined;
  const short = (name: string) => {
    const key = known(name);
    return key ? t(key) : name;
  };
  const start = (text: string) => text.charAt(0).toLocaleUpperCase(language) + text.slice(1);
  return {
    isShort: (name: string) => known(name) !== undefined,
    /** "laptop" */
    short,
    /** "the laptop" */
    the: (name: string) => (known(name) ? t("planThe", { n: short(name) }) : name),
    /** "Laptop", for the start of a line. */
    start,
    /** "10th" */
    nth: (day: number) =>
      language === "en" ? `${day}${ENDINGS[ordinals.select(day)] ?? "th"}` : t("dayOfMonth", { n: day }),
    /** "Friday" */
    weekday: (date: ISODate) => formatDate(date, language, { weekday: "long" }),
    /** "10 January". Used where everything is a few weeks away, so the year would only add length. */
    day: (date: ISODate) => formatDate(date, language, { day: "numeric", month: "long" }),
  };
}

/** Whole months from the day something was wanted to the day it comes. */
export function monthsLate(wantedBy: ISODate, reachedOn: ISODate): number {
  const [from, to] = [wantedBy, reachedOn].map((date) => date.split("-").map(Number));
  return (to[0] - from[0]) * 12 + to[1] - from[1] - (to[2] < from[2] ? 1 : 0);
}

/** Sentences in a row, without the ones that don't apply. */
export const say = (...sentences: (string | false | null | undefined)[]) => sentences.filter(Boolean).join(" ");
