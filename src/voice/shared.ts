import type { Given } from "../components/priya/plan";
import type { Language } from "../i18n/languages";

/** Sarvam accepts up to 30 seconds. Recording stops a little earlier. */
export const MAX_RECORDING_MS = 28_000;
/** Less than this holds no speech. An iPhone once sent recordings of 5 bytes. */
export const MIN_AUDIO_BYTES = 1_000;
/** Vercel rejects request bodies over 4.5 MB. */
export const MAX_AUDIO_BYTES = 4_000_000;

/** Everything said in one go to Priya: the words, and what the plan can use from them. */
export interface ToldResult {
  text: string;
  answers: Given;
}

export interface ListenResult {
  text: string;
  /** The language spoken, or null if it isn't one we support. */
  detectedLanguage: Language | null;
}

/** Each code has screen text under `error.<code>`. */
export type VoiceErrorCode = "general" | "offline" | "tooManyRequests" | "notHeard" | "audioTooLong" | "microphoneBlocked" | "unavailable";

export class VoiceError extends Error {
  constructor(readonly code: VoiceErrorCode, readonly canRetry: boolean, options?: ErrorOptions) {
    super(`Voice error: ${code}`, options);
    this.name = "VoiceError";
  }
}
