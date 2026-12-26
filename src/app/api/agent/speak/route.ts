import { loadAnswer, speechSession } from "@/voice/answers";
import { errorResponse } from "@/voice/errorResponse";
import { speak } from "@/voice/speak";

export const maxDuration = 30;

/** JSON in: `{ turnId }`. Out: MP3 audio, or `{ code, canRetry }` with an error status. */
export async function POST(request: Request) {
  // TODO before the public link: getUserId() and checkUsage(userId, "voice") from the backend layer.
  try {
    const body = await request.json().catch(() => null);
    if (typeof body?.turnId !== "string") return Response.json({ code: "general", canRetry: false }, { status: 400 });
    // Only saved answers are read, so nobody can use this route to voice their own text.
    const saved = await loadAnswer(body.turnId, speechSession(request));
    if (!saved) return Response.json({ code: "general", canRetry: true }, { status: 404 });
    return new Response(await speak(saved.answer, saved.language), { headers: { "Content-Type": "audio/mpeg" } });
  } catch (error) {
    return errorResponse(error);
  }
}
