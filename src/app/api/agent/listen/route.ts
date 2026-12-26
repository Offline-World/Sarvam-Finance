import { isLanguage } from "@/i18n/languages";
import { listen } from "@/voice/listen";
import { MAX_AUDIO_BYTES, VoiceError, type VoiceErrorCode } from "@/voice/shared";

export const maxDuration = 30;

const STATUS: Partial<Record<VoiceErrorCode, number>> = { tooManyRequests: 429, notHeard: 422, audioTooLong: 413 };

/** Form data in: `audio` and `language`. Out: ListenResult, or `{ code, canRetry }` with an error status. */
export async function POST(request: Request) {
  // TODO before the public link: getUserId() and checkUsage(userId, "voice") from the backend layer.
  try {
    if (Number(request.headers.get("content-length")) > MAX_AUDIO_BYTES + 10_000) throw new VoiceError("audioTooLong", false);
    const form = await request.formData().catch(() => null);
    const audio = form?.get("audio");
    const language = form?.get("language");
    if (!(audio instanceof File) || !audio.type.startsWith("audio/") || !isLanguage(language))
      return Response.json({ code: "general", canRetry: false }, { status: 400 });
    if (audio.size === 0) throw new VoiceError("notHeard", true);
    if (audio.size > MAX_AUDIO_BYTES) throw new VoiceError("audioTooLong", false);
    return Response.json(await listen(audio, language));
  } catch (error) {
    if (!(error instanceof VoiceError)) console.error("Listening failed", error);
    const { code, canRetry } = error instanceof VoiceError ? error : new VoiceError("general", false);
    return Response.json({ code, canRetry }, { status: STATUS[code] ?? 502 });
  }
}
