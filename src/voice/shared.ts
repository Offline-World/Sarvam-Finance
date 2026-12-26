import type { Language } from "../i18n/languages";

/** Sarvam accepts up to 30 seconds. Recording stops a little earlier. */
export const MAX_RECORDING_MS = 28_000;
/** Vercel rejects request bodies over 4.5 MB. */
export const MAX_AUDIO_BYTES = 4_000_000;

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
