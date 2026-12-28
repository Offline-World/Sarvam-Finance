import "server-only";
import { SarvamAIClient } from "sarvamai";
import { dictateCost, reserve } from "../agent/live";
import { answersFrom, picked, RULES } from "../components/priya/told";
import { toSarvamCode, type Language } from "../i18n/languages";
import { COUNTED_SECONDS, recordingFile, sarvamFailure, TIMEOUT_MS } from "./listen";
import { VoiceError, type ToldResult } from "./shared";

/** Turn one recording of all the answers into the ones the plan can use. */
export async function tell(audio: Blob, language: Language): Promise<ToldResult> {
  const apiSubscriptionKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiSubscriptionKey) throw new Error("SARVAM_API_KEY is missing. Set it in .env.local.");
  // Not tried twice: Priya's questions are there if this fails, and a repeat is charged again.
  const client = new SarvamAIClient({ apiSubscriptionKey, maxRetries: 0 });
  const file = recordingFile(audio);
  try {
    const startedAt = performance.now();
    const settle = await reserve(dictateCost(COUNTED_SECONDS));
    const reply = await client.dictate.transcribe({
      file,
      language_code: toSarvamCode(language, "realtime"),
      // With the default, a Telugu salary of 45,000 came back as 45,00,000.
      style: { preset: "none" },
      output_rules: RULES,
    }, { abortSignal: AbortSignal.timeout(TIMEOUT_MS) });
    await settle(dictateCost(COUNTED_SECONDS));
    const text = reply.transcript.trim();
    const degraded = reply.degraded ?? reply.output?.degraded ?? null;
    console.info("Sarvam Dictate", { language, degraded, bytes: audio.size, durationMs: Math.round(performance.now() - startedAt) });
    if (!text) throw new VoiceError("notHeard", true);
    if (degraded || !reply.output?.text) throw new VoiceError("general", true);
    return { text, answers: answersFrom(picked.parse(JSON.parse(reply.output.text)), text) };
  } catch (error) {
    throw sarvamFailure(error, "Dictate", file);
  }
}
