import type { ISODate } from "@/lib/money/dates";
import { en, type TextKey } from "./en";
import { formatDate as writtenDate, formatMoney as writtenMoney, monthName } from "./format";
import { hi } from "./hi";
import { LANGUAGE_NAMES, LANGUAGES, type Language } from "./languages";
import { otherLanguages } from "./others";
import { te } from "./te";

export type { Language, TextKey };
export type Values = Record<string, string | number>;

export const languages = LANGUAGES.map((code) => ({ code, name: LANGUAGE_NAMES[code] }));

const text: Record<Language, Partial<Record<TextKey, string>>> = { en, hi, te, ...otherLanguages };

export function translate(language: Language, key: TextKey, values: Values = {}): string {
  const template = text[language][key] ?? en[key];
  const filled = template.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));
  return filled.replace(/\b1 (month|day|number)s\b/g, "1 $1");
}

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
    format = new Intl.DateTimeFormat(`${localeOf(language)}-u-nu-latn`, { ...options, timeZone: "UTC" });
    dateFormats.set(key, format);
  }
  // Browsers without a language's month names write "M01", so those come from our own list.
  return format.format(new Date(`${date}T00:00:00Z`)).replace(/\bM(\d\d)\b/, (_, month) => monthName(Number(month), language));
}

export { sampleQuestions } from "./questions";
