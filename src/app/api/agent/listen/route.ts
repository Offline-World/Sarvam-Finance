import { connection } from "next/server";
import { liveEnabled } from "@/agent/live";
import { isLanguage } from "@/i18n/languages";
import { errorResponse } from "@/voice/errorResponse";
import { listen } from "@/voice/listen";
import { MAX_AUDIO_BYTES, VoiceError } from "@/voice/shared";

export const maxDuration = 30;

/** Whether voice is switched on, so the browser can check before it asks for the microphone. */
export async function GET() {
  // Read the switch on every request, not once during the build.
  await connection();
  return Response.json({ live: liveEnabled() });
}

/** Form data in: `audio`, `language`, and `short` for an answer of a word or two. Out: ListenResult, or `{ code, canRetry }` with an error status. */
export async function POST(request: Request) {
  // TODO before the public link: getUserId() and checkUsage(userId, "voice") from the backend layer.
  try {
    if (!liveEnabled()) throw new VoiceError("unavailable", false);
    if (Number(request.headers.get("content-length")) > MAX_AUDIO_BYTES + 10_000) throw new VoiceError("audioTooLong", false);
    const form = await request.formData().catch(() => null);
    const audio = form?.get("audio");
    const language = form?.get("language");
    if (!(audio instanceof File) || !audio.type.startsWith("audio/") || !isLanguage(language))
      return Response.json({ code: "general", canRetry: false }, { status: 400 });
    if (audio.size === 0) throw new VoiceError("notHeard", true);
    if (audio.size > MAX_AUDIO_BYTES) throw new VoiceError("audioTooLong", false);
    return Response.json(await listen(audio, language, { detect: !form?.has("short") }));
  } catch (error) {
    return errorResponse(error);
  }
}
