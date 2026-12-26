import { VoiceError, type VoiceErrorCode } from "./shared";

const STATUS: Partial<Record<VoiceErrorCode, number>> = { tooManyRequests: 429, notHeard: 422, audioTooLong: 413 };

/** `{ code, canRetry }` for any failure. Unexpected ones are logged and shown as "general". */
export function errorResponse(error: unknown): Response {
  if (!(error instanceof VoiceError)) console.error("Voice request failed", error);
  const { code, canRetry } = error instanceof VoiceError ? error : new VoiceError("general", false);
  return Response.json({ code, canRetry }, { status: STATUS[code] ?? 502 });
}
