import "server-only";
import { SarvamAIClient, SarvamAIError } from "sarvamai";
import { reserve, translationCost } from "../agent/live";
import { formatDate } from "../i18n/format";
import { toSarvamCode, type Language } from "../i18n/languages";
import { counted } from "../status/usage";
import { VoiceError } from "./shared";

const REMINDER = "Hello. This is a friendly payment reminder. Please note the amount and due date.";
const MAX_ATTEMPTS = 2;
const TIMEOUT_MS = 20_000;
const MAX_TRANSLATED_LENGTH = 500;

export async function buyerReminder(amount: number, dueDate: string, language: Language, signal: AbortSignal): Promise<string> {
  const date = formatDate(dueDate, language, { year: true });
  const wording = language === "en" ? REMINDER : await translateReminder(language, signal);
  // Amount and date are added after translation, so neither value comes from the model.
  const rupees = amount.toLocaleString("en-IN", {
    style: "currency", currency: "INR", minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  });
  return [wording, rupees + ".", date + "."].join("\n");
}

async function translateReminder(language: Language, signal: AbortSignal): Promise<string> {
  signal.throwIfAborted();
  const apiSubscriptionKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiSubscriptionKey) throw new Error("SARVAM_API_KEY is missing.");
  const cost = translationCost(REMINDER.length);
  const settle = await reserve(cost * MAX_ATTEMPTS);
  const client = new SarvamAIClient({ apiSubscriptionKey, maxRetries: MAX_ATTEMPTS - 1 });
  const abortSignal = AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]);
  try {
    const reply = await counted("translate", () => client.text.translate({
      input: REMINDER, source_language_code: "en-IN", target_language_code: toSarvamCode(language, "standard"),
      model: "sarvam-translate:v1",
    }, { abortSignal }));
    await settle(cost);
    const text = typeof reply.translated_text === "string" ? reply.translated_text.trim() : "";
    if (!text || text.length > MAX_TRANSLATED_LENGTH || /[\p{N}₹]/u.test(text)) throw new Error("Sarvam returned invalid reminder wording.");
    return text;
  } catch (error) {
    const status = error instanceof SarvamAIError ? error.statusCode : undefined;
    console.warn("Sarvam reminder translation failed", { status, language, errorType: error instanceof Error ? error.name : "unknown" });
    throw new VoiceError(status === 429 ? "tooManyRequests" : "general", true, { cause: error });
  }
}
