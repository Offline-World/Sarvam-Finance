import type { ISODate } from "@/lib/money/dates";
import { en as screens, type TextKey as ScreenKey } from "./en";
import { formatDate as writtenDate, formatMoney as writtenMoney, monthName, withOwnDateNames } from "./format";
import { guide, type GuideKey } from "./guide";
import { guide as guideHi } from "./guide-hi";
import { guide as guideTe } from "./guide-te";
import { hi } from "./hi";
import { LANGUAGE_NAMES, LANGUAGES, type Language } from "./languages";
import { MESSAGES, type Messages } from "./messages";
import { inOwnScript } from "./own-script";
import { te } from "./te";

export type TextKey = ScreenKey | GuideKey;
export type { Language };
export type Values = Record<string, string | number>;

/** For the language menu. */
export const languages = LANGUAGES.map((code) => ({ code, name: LANGUAGE_NAMES[code] }));

const en: Record<TextKey, string> = { ...screens, ...guide };
const text: Partial<Record<Language, Partial<Record<TextKey, string>>>> = { en, hi: { ...hi, ...guideHi }, te: { ...te, ...guideTe } };

/** The words of one language, as each file in ./more holds them. */
export interface MoreText {
  text: Record<string, string>;
  messages: Record<string, string>;
}

/** Fetched when they are chosen, so nobody downloads eleven languages to read one. */
const more: Partial<Record<Language, () => Promise<{ default: MoreText }>>> = {
  ta: () => import("./more/ta.json"),
  kn: () => import("./more/kn.json"),
  ml: () => import("./more/ml.json"),
  mr: () => import("./more/mr.json"),
  bn: () => import("./more/bn.json"),
  gu: () => import("./more/gu.json"),
  pa: () => import("./more/pa.json"),
  or: () => import("./more/or.json"),
};
const loading = new Map<Language, Promise<void>>();
const listeners = new Set<() => void>();

export const hasText = (language: Language): boolean => text[language] !== undefined;

/** Get a language's words ready. Until then, and if they can't be fetched, the page is in English. */
export function loadText(language: Language): Promise<void> {
  const fetchIt = more[language];
  if (hasText(language) || !fetchIt) return Promise.resolve();
  let ready = loading.get(language);
  if (!ready) {
    ready = fetchIt().then(({ default: found }) => {
      text[language] = found.text;
      MESSAGES[language] = found.messages as Messages;
      listeners.forEach((listener) => listener());
    }).catch((error) => {
      // Choosing the language again tries again.
      loading.delete(language);
      console.warn(`The ${language} words couldn't be fetched`, error);
    });
    loading.set(language, ready);
  }
  return ready;
}

/** Hear when another language is ready. */
export function onText(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function translate(language: Language, key: TextKey, values: Values = {}): string {
  const template = inOwnScript(text[language]?.[key] ?? en[key], language);
  const filled = template.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));
  return filled.replace(/\b1 (month|day|number)s\b/g, "1 $1");
}

/**
 * Words that one of our own buttons wrote in one language, in another. Null when they aren't ours, or hold a value such as a date
 * that would have to be translated too. Both languages have to be loaded.
 */
export function ownWordsIn(written: string, from: Language, to: Language): string | null {
  const words = inOwnScript(written, from);
  for (const key of Object.keys(en) as TextKey[]) {
    const template = inOwnScript(text[from]?.[key] ?? "", from);
    if (template === words) return translate(to, key);
    const parts = template.split(/\{(\w+)\}/);
    if (parts.length === 1 || parts.filter((_, i) => i % 2 === 0).join("").trim().length < 6) continue;
    const pattern = parts.map((part, i) => (i % 2 ? "(₹?[\\d,]+)" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))).join("");
    const found = new RegExp(`^${pattern}$`).exec(words);
    if (found) return translate(to, key, Object.fromEntries(parts.filter((_, i) => i % 2).map((name, i) => [name, found[i + 1]])));
  }
  return null;
}

export { inOwnScript };

export function localeOf(language: Language): string {
  return `${language}-IN`;
}

/** Whole rupees with Indian grouping, such as ₹1,40,000. Written the same way in every language. */
export function formatMoney(amount: number): string {
  return writtenMoney(amount, "en");
}

/** Short amounts for tight spaces, such as 16k or 1.4L. */
export function formatShort(amount: number): string {
  const size = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  const trim = (value: number) => value.toFixed(1).replace(/\.0$/, "");
  if (size >= 99_950) return `${sign}${trim(size / 1_00_000)}L`;
  if (size >= 9_950) return `${sign}${Math.round(size / 1_000)}k`;
  if (size >= 1_000) return `${sign}${trim(size / 1_000)}k`;
  return `${sign}${Math.round(size)}`;
}

const dateFormats = new Map<string, Intl.DateTimeFormat>();

/** A day and month are written as in the agent's answers. Charts and headings can ask for other parts. */
export function formatDate(
  date: ISODate,
  language: Language,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" },
): string {
  if (options.day && !options.weekday && (options.month === "long" || language !== "en"))
    return writtenDate(date, language, { year: options.year !== undefined });
  const key = language + JSON.stringify(options);
  let format = dateFormats.get(key);
  if (!format) {
    // Without the language, a browser would use its own, so ask for English and put our names in below.
    const locale = Intl.DateTimeFormat.supportedLocalesOf(localeOf(language)).length > 0 ? localeOf(language) : "en-IN";
    format = new Intl.DateTimeFormat(`${locale}-u-nu-latn`, { ...options, timeZone: "UTC" });
    dateFormats.set(key, format);
  }
  // Browsers without a language's month names write "M01", so those come from our own list.
  const written = format.format(new Date(`${date}T00:00:00Z`)).replace(/\bM(\d\d)\b/, (_, month) => monthName(Number(month), language));
  return withOwnDateNames(written, language, { weekday: options.weekday === "short", month: options.month === "short" });
}

export { sampleQuestionIn, sampleQuestions } from "./questions";
