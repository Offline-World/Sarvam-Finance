import type { ISODate } from "@/lib/money/dates";
import { en, type TextKey } from "./en";
import { hi } from "./hi";
import { otherLanguages } from "./others";
import { te } from "./te";

export type { TextKey };
export type Language = "en" | "hi" | "te" | "ta" | "kn" | "ml" | "mr" | "bn" | "gu" | "pa" | "or";
export type Values = Record<string, string | number>;

/** `complete` is false where only the most-used words are translated. Missing text shows in English. */
export const languages: { code: Language; name: string; locale: string; complete: boolean }[] = [
  { code: "en", name: "English", locale: "en-IN", complete: true },
  { code: "hi", name: "हिन्दी", locale: "hi-IN", complete: false },
  { code: "te", name: "తెలుగు", locale: "te-IN", complete: false },
  { code: "ta", name: "தமிழ்", locale: "ta-IN", complete: false },
  { code: "kn", name: "ಕನ್ನಡ", locale: "kn-IN", complete: false },
  { code: "ml", name: "മലയാളം", locale: "ml-IN", complete: false },
  { code: "mr", name: "मराठी", locale: "mr-IN", complete: false },
  { code: "bn", name: "বাংলা", locale: "bn-IN", complete: false },
  { code: "gu", name: "ગુજરાતી", locale: "gu-IN", complete: false },
  { code: "pa", name: "ਪੰਜਾਬੀ", locale: "pa-IN", complete: false },
  { code: "or", name: "ଓଡ଼ିଆ", locale: "or-IN", complete: false },
];

const text: Record<Language, Partial<Record<TextKey, string>>> = { en, hi, te, ...otherLanguages };

export function translate(language: Language, key: TextKey, values: Values = {}): string {
  const template = text[language][key] ?? en[key];
  const filled = template.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));
  return filled.replace(/\b1 (month|day|number)s\b/g, "1 $1");
}

export function localeOf(language: Language): string {
  return languages.find((item) => item.code === language)?.locale ?? "en-IN";
}

/** Whole rupees with Indian grouping, such as ₹1,40,000. */
export function formatMoney(amount: number): string {
  const rounded = Math.round(amount);
  return `${rounded < 0 ? "−" : ""}₹${Math.abs(rounded).toLocaleString("en-IN")}`;
}

/** Short amounts for tight spaces, such as 16k or 1.4L. */
export function formatShort(amount: number): string {
  const size = Math.abs(amount);
  const sign = amount < 0 ? "−" : "";
  const trim = (value: number) => value.toFixed(1).replace(/\.0$/, "");
  if (size >= 99_950) return `${sign}${trim(size / 1_00_000)}L`;
  if (size >= 9_950) return `${sign}${Math.round(size / 1_000)}k`;
  if (size >= 1_000) return `${sign}${trim(size / 1_000)}k`;
  return `${sign}${Math.round(size)}`;
}

const dateFormats = new Map<string, Intl.DateTimeFormat>();

export function formatDate(
  date: ISODate,
  language: Language,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" },
): string {
  const key = language + JSON.stringify(options);
  let format = dateFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(`${localeOf(language)}-u-nu-latn`, { ...options, timeZone: "UTC" });
    dateFormats.set(key, format);
  }
  return format.format(new Date(`${date}T00:00:00Z`));
}

export { sampleQuestions } from "./questions";
