import type { Language } from "./languages";
import { MESSAGES, type MessageKey } from "./messages";
import { inOwnScript } from "./own-script";

export type MessageValues = Record<string, string | number>;

const reported = new Set<string>();

/** Screen text for a key, with each {slot} filled in. Shows English, and logs once, if there is no translation. */
export function translate(language: Language, key: MessageKey, values: MessageValues = {}): string {
  const translated = MESSAGES[language]?.[key];
  const id = `${language}:${key}`;
  if (translated === undefined && !reported.has(id)) {
    reported.add(id);
    console.warn(`Missing translation: ${id}`);
  }
  return inOwnScript(translated ?? MESSAGES.en[key], language).replace(/\{(\w+)\}/g, (_, slot: string) => {
    if (!Object.hasOwn(values, slot)) throw new Error(`"${key}" needs a value for {${slot}}`);
    return String(values[slot]);
  });
}
