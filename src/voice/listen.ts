import "server-only";
import { SarvamAIClient, SarvamAIError, type SarvamAI } from "sarvamai";
import { BudgetError, listeningCost, reserve } from "../agent/live";
import { fromSarvamCode, toSarvamCode, type Language } from "../i18n/languages";
import { VoiceError, type ListenResult } from "./shared";

export const TIMEOUT_MS = 20_000;
/** Sarvam's longest recording. The real length isn't reported, so each one is counted as this long. */
export const COUNTED_SECONDS = 30;
const MAX_ATTEMPTS = 2;

/** Turn one recording into text. Spoken amounts come back as digits. */
export async function listen(audio: Blob, chosen: Language, { detect = true } = {}): Promise<ListenResult> {
  const apiSubscriptionKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiSubscriptionKey) throw new Error("SARVAM_API_KEY is missing. Set it in .env.local.");
  const client = new SarvamAIClient({ apiSubscriptionKey, maxRetries: MAX_ATTEMPTS - 1 });
  const abortSignal = AbortSignal.timeout(TIMEOUT_MS);

  const file = recordingFile(audio);
  const send = async (language_code: SarvamAI.SpeechToTextLanguage) => {
    const startedAt = performance.now();
    const settle = await reserve(listeningCost(COUNTED_SECONDS) * MAX_ATTEMPTS);
    const reply = await client.speechToText.transcribe(
      { file, model: "saaras:v4", mode: "transcribe", language_code }, { abortSignal });
    await settle(listeningCost(COUNTED_SECONDS));
    console.info("Sarvam speech to text", {
      requested: language_code, detected: reply.language_code, bytes: audio.size,
      durationMs: Math.round(performance.now() - startedAt),
    });
    return reply;
  };

  try {
    if (!detect) {
      // One or two words are too few to tell the language from. "लाख" alone is written down as English.
      const text = (await send(toSarvamCode(chosen, "standard"))).transcript.trim();
      if (!text) throw new VoiceError("notHeard", true);
      return { text, detectedLanguage: null };
    }
    // Detect the language: when told the wrong one, Sarvam translates the speech instead of writing it down.
    let reply = await send("unknown");
    let detectedLanguage = reply.language_code ? fromSarvamCode(reply.language_code) : null;
    if (reply.transcript.trim() && !detectedLanguage) {
      // Hindi can be taken for Urdu, for example. Trust the language picked on screen instead.
      reply = await send(toSarvamCode(chosen, "standard"));
      detectedLanguage = null;
    }
    const text = reply.transcript.trim();
    if (!text) throw new VoiceError("notHeard", true);
    return { text, detectedLanguage };
  } catch (error) {
    throw sarvamFailure(error, "speech to text", file);
  }
}

/** Browsers send "audio/webm;codecs=opus". Sarvam accepts only the part before the semicolon. */
export const recordingFile = (audio: Blob) => new File([audio], "recording", { type: audio.type.split(";")[0].trim() });

/** Sarvam's own errors, logged and turned into our codes. Ours pass through. */
export function sarvamFailure(error: unknown, service: string, { type, size }: File): unknown {
  if (error instanceof VoiceError || error instanceof BudgetError) return error;
  const sarvam = error instanceof SarvamAIError ? error : undefined;
  const status = sarvam?.statusCode;
  const { code, message } = (sarvam?.body as Partial<SarvamAI.ErrorMessage> | undefined)?.error ?? {};
  console.warn(`Sarvam ${service} failed`, {
    status, type, bytes: size, errorType: error instanceof Error ? error.name : "unknown",
    // Why Sarvam refused it, and the number their support asks for.
    code, reason: message?.slice(0, 300), requestId: sarvam?.requestId,
  });
  return new VoiceError(status === 429 ? "tooManyRequests" : "general", true, { cause: error });
}
