import "server-only";
import { SarvamAIClient, SarvamAIError } from "sarvamai";
import { reserve, translationCost } from "../agent/live";
import { withSameNumbers } from "../agent/numbers";
import { toSarvamCode, type Language } from "../i18n/languages";
import { VoiceError } from "./shared";

/** Sarvam-Translate's limit for one request. */
export const MAX_TRANSLATED = 2_000;
const MAX_ATTEMPTS = 2;
const TIMEOUT_MS = 15_000;

/** A question or an answer in another language. Null when the translation lost or changed an amount, so it can't be shown. */
export async function translateMessage(text: string, from: Language, to: Language, signal: AbortSignal): Promise<string | null> {
  signal.throwIfAborted();
  const apiSubscriptionKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiSubscriptionKey) throw new Error("SARVAM_API_KEY is missing.");
  const cost = translationCost(text.length);
  const settle = await reserve(cost * MAX_ATTEMPTS);
  const client = new SarvamAIClient({ apiSubscriptionKey, maxRetries: MAX_ATTEMPTS - 1 });
  try {
    const reply = await client.text.translate({
      input: text, source_language_code: toSarvamCode(from, "standard"), target_language_code: toSarvamCode(to, "standard"),
      model: "sarvam-translate:v1",
    }, { abortSignal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]) });
    await settle(cost);
    const translated = typeof reply.translated_text === "string" ? reply.translated_text.trim() : "";
    const safe = translated && withSameNumbers(text, translated);
    if (!safe) console.warn("A translated message lost or changed a number, so it isn't shown", { from, to, characters: text.length });
    return safe || null;
  } catch (error) {
    const status = error instanceof SarvamAIError ? error.statusCode : undefined;
    console.warn("Sarvam message translation failed", { status, from, to, errorType: error instanceof Error ? error.name : "unknown" });
    throw new VoiceError(status === 429 ? "tooManyRequests" : "general", true, { cause: error });
  }
}
