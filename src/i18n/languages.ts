export const LANGUAGES = ["en", "hi", "te", "ta", "kn", "ml", "mr", "bn", "gu", "pa", "or"] as const;
export type Language = (typeof LANGUAGES)[number];

export const DEFAULT_LANGUAGE: Language = "en";

/** Languages the whole site is written in. Only these are in the menu: a page that is half English helps nobody. */
export const SCREEN_LANGUAGES = ["en", "hi", "te"] as const satisfies readonly Language[];

/** For any language Sarvam can hear and answer in, what the screens are written in. */
export const screenLanguage = (language: Language): Language =>
  (SCREEN_LANGUAGES as readonly Language[]).includes(language) ? language : DEFAULT_LANGUAGE;

/** Each language's own name, for the language picker. */
export const LANGUAGE_NAMES: Record<Language, string> = {
  en: "English",
  hi: "हिन्दी",
  te: "తెలుగు",
  ta: "தமிழ்",
  kn: "ಕನ್ನಡ",
  ml: "മലയാളം",
  mr: "मराठी",
  bn: "বাংলা",
  gu: "ગુજરાતી",
  pa: "ਪੰਜਾਬੀ",
  or: "ଓଡ଼ିଆ",
};

/**
 * standard: speech to text, text to speech and translation
 * realtime: Dictate and realtime speech to text
 */
export type SarvamService = "standard" | "realtime";
type SarvamCode<L extends Language> = L extends "or" ? "od-IN" | "or-IN" : `${L}-IN`;

/** Sarvam's code for a language. Only Odia differs between services. */
export function toSarvamCode(language: Language, service: "standard"): Exclude<SarvamCode<Language>, "or-IN">;
export function toSarvamCode(language: Language, service: "realtime"): Exclude<SarvamCode<Language>, "od-IN">;
export function toSarvamCode(language: Language, service: SarvamService): SarvamCode<Language> {
  if (language === "or") return service === "standard" ? "od-IN" : "or-IN";
  return `${language}-IN`;
}

/** Our code for one Sarvam returned, or null for a language we don't support. */
export function fromSarvamCode(code: string): Language | null {
  const short = code.split("-")[0].toLowerCase();
  if (short === "od") return "or";
  return isLanguage(short) ? short : null;
}

export function isLanguage(value: unknown): value is Language {
  return (LANGUAGES as readonly unknown[]).includes(value);
}
