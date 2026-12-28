import "server-only";
import { SarvamAIClient, SarvamAIError, type SarvamAI } from "sarvamai";
import { reserve, speakingCost } from "../agent/live";
import { toSarvamCode, type Language } from "../i18n/languages";
import { VoiceError } from "./shared";
import { spokenText } from "./spokenText";

const TIMEOUT_MS = 20_000;
const MAX_ATTEMPTS = 2;
/** Sarvam's limit for one request. Answers are a few sentences, so this should never be reached. */
const MAX_CHARACTERS = 2_500;

type Voice = { model: SarvamAI.TextToSpeechModel; speaker: SarvamAI.TextToSpeechSpeaker };
const flash = (speaker: SarvamAI.TextToSpeechSpeaker): Voice => ({ model: "bulbul:v4-flash", speaker });

/** English, Hindi and Telugu were chosen by listening. The others still need a speaker to check them. */
const VOICES: Record<Language, Voice> = {
  en: flash("simran_en_conversation"),
  hi: flash("ritu_hi_banking"),
  // A Hindi voice on purpose: the Telugu ones often ran sentences together without a pause.
  te: flash("ritu_hi_banking"),
  kn: flash("chaitra_kn_conversation"),
  mr: flash("ishita_mr_conversational"),
  bn: flash("roopa_bn_conversational"),
  gu: flash("pooja_gu_conversational"),
  // Priya is a woman. The newer model has only men in Tamil and Punjabi, and no Malayalam or Odia.
  ta: { model: "bulbul:v3", speaker: "kavitha" },
  pa: { model: "bulbul:v3", speaker: "kavitha" },
  ml: { model: "bulbul:v3", speaker: "kavitha" },
  or: { model: "bulbul:v3", speaker: "kavitha" },
};

/** Read an answer aloud. Returns MP3 audio. */
export async function speak(answer: string, language: Language, signal?: AbortSignal): Promise<Uint8Array<ArrayBuffer>> {
  signal?.throwIfAborted();
  const apiSubscriptionKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiSubscriptionKey) throw new Error("SARVAM_API_KEY is missing. Set it in .env.local.");
  const text = spokenText(answer, language).trim();
  if (!text || text.length > MAX_CHARACTERS) throw new Error(`Can't read aloud ${text.length} characters`);

  const cost = speakingCost(VOICES[language].model, text.length);
  const settle = await reserve(cost * MAX_ATTEMPTS);
  const client = new SarvamAIClient({ apiSubscriptionKey, maxRetries: MAX_ATTEMPTS - 1 });
  const startedAt = performance.now();
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const abortSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  try {
    const reply = await client.textToSpeech.convert(
      { text, language_code: toSarvamCode(language, "standard"), ...VOICES[language], output_audio_codec: "mp3" },
      { abortSignal });
    await settle(cost);
    const audio = Buffer.from(reply.audios?.[0] ?? "", "base64");
    if (audio.length === 0) throw new Error("Sarvam returned no audio.");
    console.info("Sarvam text to speech", {
      language, characters: text.length, bytes: audio.length, durationMs: Math.round(performance.now() - startedAt),
    });
    return new Uint8Array(audio);
  } catch (error) {
    const status = error instanceof SarvamAIError ? error.statusCode : undefined;
    console.warn("Sarvam text to speech failed", { status, language, errorType: error instanceof Error ? error.name : "unknown" });
    throw new VoiceError(status === 429 ? "tooManyRequests" : "general", true, { cause: error });
  }
}
