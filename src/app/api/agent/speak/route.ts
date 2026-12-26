import { liveEnabled } from "@/agent/live";
import { readAnswer } from "@/voice/answers";
import { errorResponse } from "@/voice/errorResponse";
import { VoiceError } from "@/voice/shared";
import { speak } from "@/voice/speak";

export const maxDuration = 30;

/** JSON in: `{ speech }`, as sent with the answer. Out: MP3 audio, or `{ code, canRetry }` with an error status. */
export async function POST(request: Request) {
  // TODO before the public link: getUserId() and checkUsage(userId, "voice") from the backend layer.
  try {
    if (!liveEnabled()) throw new VoiceError("unavailable", false);
    const body = await request.json().catch(() => null);
    if (typeof body?.speech !== "string") return Response.json({ code: "general", canRetry: false }, { status: 400 });
    const saved = readAnswer(body.speech);
    if (!saved) return Response.json({ code: "general", canRetry: false }, { status: 404 });
    return new Response(await speak(saved.answer, saved.language), { headers: { "Content-Type": "audio/mpeg" } });
  } catch (error) {
    return errorResponse(error);
  }
}
