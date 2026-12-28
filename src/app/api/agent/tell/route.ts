import { errorResponse } from "@/voice/errorResponse";
import { notARecording, readRecording } from "@/voice/recording-form";
import { tell } from "@/voice/tell";

export const maxDuration = 30;

/** Form data in: `audio` and `language`. Out: ToldResult, or `{ code, canRetry }` with an error status. */
export async function POST(request: Request) {
  try {
    const recording = await readRecording(request);
    return recording ? Response.json(await tell(recording.audio, recording.language)) : notARecording();
  } catch (error) {
    return errorResponse(error);
  }
}
