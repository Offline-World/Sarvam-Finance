import { LANGUAGES } from "@/i18n/languages";
import { monthName } from "@/i18n/format";
import { addMonths, type ISODate } from "@/lib/money/dates";
import { HORIZON_MONTHS } from "@/lib/money/forecast";
import type { MoneyState } from "@/lib/money/types";
import { paymentWeek, weekdayOf } from "@/lib/money/weekdays";

/** Stands where a day was named, once it has been read. */
export const DAY = "§";

export interface NamedDays {
  /** In the order they were said. Null when it isn't clear which day is meant. */
  days: (ISODate | null)[];
  /** The question with DAY in place of each one, so its numbers aren't read as amounts. */
  rest: string;
}

/** People and speech recognition leave out the dot under a letter, as in फ़रवरी, and the invisible joiners in సప్లయర్‌కి. */
export const plain = (text: string) => text.normalize("NFC").toLowerCase().normalize("NFD").replace(/[\u093c\u0a3c\u200c\u200d]/g, "").normalize("NFC");

const otherSpellings: string[][] = [
  ["jan"], ["feb"], ["mar", "మార్చ్"], ["apr"], [], ["jun"], ["jul", "జూలై"], ["aug", "ఆగస్ట్"],
  ["sep", "sept", "सितम्बर", "సెప్టెంబరు"], ["oct", "अक्तूबर", "అక్టోబరు"], ["nov", "नवम्बर", "నవంబరు"], ["dec", "दिसम्बर", "డిసెంబరు"],
];
const fullNames = otherSpellings.map((_, i) => LANGUAGES.map((language) => plain(monthName(i + 1, language))));
const monthNames = fullNames.map((names, i) => [...names, ...otherSpellings[i].map(plain)]);

const starts = String.raw`(?<![\p{L}\p{M}\p{N}])`;
const ends = String.raw`(?![\p{L}\p{M}\p{N}])`;
const day = String.raw`(3[01]|[12]\d|0?[1-9])`;
const year = String.raw`(?:[\s,]+(20\d\d)${ends})?`;
const month = `(${monthNames.flat().sort((a, b) => b.length - a.length).join("|")})(?:లో|న)?`;
const dates = [
  new RegExp(String.raw`(?<![\d.,/₹-])${day}\s*(?:st|nd|rd|th|వ తేదీ|వ)?\s+(?:of\s+)?${month}${ends}${year}`, "gu"),
  new RegExp(String.raw`${starts}${month}\s+${day}(?!\d)(?:st|nd|rd|th|వ తేదీన|వ తేదీ|వ|న)?${ends}${year}`, "gu"),
];

/** Sunday first, as in weekdayOf. */
const weekdays = [
  "sunday|रविवार|इतवार|संडे|ఆదివారం|సండే",
  "monday|mon|सोमवार|मंडे|సోమవారం|మండే",
  "tuesday|tues|tue|मंगलवार|ట్యూస్డే|మంగళవారం",
  "wednesday|wed|बुधवार|వెడ్నెస్డే|బుధవారం",
  "thursday|thurs|thur|thu|गुरुवार|गुरूवार|बृहस्पतिवार|थर्सडे|గురువారం|థర్స్డే",
  "friday|fri|शुक्रवार|फ्राइडे|శుక్రవారం|ఫ్రైడే",
  "saturday|शनिवार|सैटरडे|శనివారం|సాటర్డే",
].map((names) => new RegExp(`${starts}(?:${names})${ends}`, "gu"));

/** "The 3rd", "3/2/2027" and "February" without a day could each be read more than one way. "May", "march" and "మార్చి" are ordinary words too. */
const wordsToo = new Set(["may", "march", "మార్చి"]);
const unclear = [
  /(?<!\d)\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}(?!\d)/gu,
  /\bon \d{1,2}\/\d{1,2}(?!\d)/gu,
  /\b(?:on|by) (?:the )?\d{1,2}(?:st|nd|rd|th)\b/gu,
  /(?<!\d)\d{1,2}\s*(?:तारीख|వ తేదీ)/gu,
  new RegExp(`${starts}(?:${fullNames.flat().filter((name) => !wordsToo.has(name)).join("|")})(?:లో|న)?${ends}`, "gu"),
];

/** Words beside a day that make it a different day, or a stretch of days. */
const notThatDay = [
  /\b(?:next|last|every|each|before|after|until|till|by|since|from|between) (?:the )?§/u,
  /(?:अगले|पिछले|हर|వచ్చే|గత|ప్రతి) §/u,
  /§ ?(?:को |के |కి |కు )?(?:से|तक|पहले|बाद|లోపు|లోగా|తర్వాత|ముందు|వరకు|నుంచి|నుండి)(?![\p{L}\p{M}])/u,
];
/** Whether the first day in `rest` is said as that exact day. */
export const isExactly = (rest: string) => !notThatDay.some((pattern) => pattern.test(rest));

function onDate(state: Pick<MoneyState, "today">, name: string, dayOfMonth: string, said?: string): ISODate | null {
  const monthOfYear = monthNames.findIndex((names) => names.includes(name)) + 1;
  const inYear = (value: number) => `${value}-${String(monthOfYear).padStart(2, "0")}-${dayOfMonth.padStart(2, "0")}`;
  const thisYear = Number(state.today.slice(0, 4));
  // Without a year it is the next one, as the assistant is told.
  const date = said ? inYear(Number(said)) : inYear(thisYear) < state.today ? inYear(thisYear + 1) : inYear(thisYear);
  const parsed = new Date(`${date}T00:00:00Z`);
  const exists = !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date);
  return exists && date >= state.today && date <= addMonths(state.today, HORIZON_MONTHS) ? date : null;
}

/** Every day named in a question, such as "3 February", "ఫిబ్రవరి 3న" or "शुक्रवार". `text` has been through `normalise`. */
export function readDays(text: string, state: Pick<MoneyState, "today" | "dated">): NamedDays {
  const found: { at: number; length: number; date: ISODate | null }[] = [];
  let rest = plain(text);
  const take = (pattern: RegExp, read: (match: string[]) => ISODate | null) => {
    // Blanked out, so a later pattern can't read the same words, and every position stays right.
    rest = rest.replace(pattern, (...match) => {
      const [whole] = match as string[];
      found.push({ at: match.find((part) => typeof part === "number") as number, length: whole.length, date: read(match as string[]) });
      return " ".repeat(whole.length);
    });
  };
  take(dates[0], ([, dayOfMonth, name, said]) => onDate(state, name, dayOfMonth, said));
  take(dates[1], ([, name, dayOfMonth, said]) => onDate(state, name, dayOfMonth, said));
  const week = paymentWeek(state);
  weekdays.forEach((pattern, i) => take(pattern, () => week.find((date) => weekdayOf(date) === i) ?? null));
  for (const pattern of unclear) take(pattern, () => null);

  found.sort((a, b) => a.at - b.at);
  for (const { at, length } of found.toReversed()) rest = `${rest.slice(0, at)} ${DAY} ${rest.slice(at + length)}`;
  return { days: found.map(({ date }) => date), rest: rest.replace(/\s+/g, " ").trim() };
}
