import { connection } from "next/server";
import { liveEnabled } from "@/agent/live";
import { errorResponse } from "@/voice/errorResponse";
import { listen } from "@/voice/listen";
import { notARecording, readRecording } from "@/voice/recording-form";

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
    const recording = await readRecording(request);
    if (!recording) return notARecording();
    const { audio, language, form } = recording;
    return Response.json(await listen(audio, language, { detect: !form.has("short") }));
  } catch (error) {
    return errorResponse(error);
  }
}
