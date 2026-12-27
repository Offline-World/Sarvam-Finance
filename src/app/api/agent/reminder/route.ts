import { z } from "zod";
import { liveEnabled } from "@/agent/live";
import { LANGUAGES } from "@/i18n/languages";
import { buyerReminder } from "@/voice/buyer-reminder";
import { errorResponse } from "@/voice/errorResponse";
import { VoiceError } from "@/voice/shared";
import { speak } from "@/voice/speak";

export const maxDuration = 30;
const MAX_BODY_BYTES = 1_024;
const BODY_TIMEOUT_MS = 27_000;
const input = z.strictObject({
  amount: z.number().positive().max(Number.MAX_SAFE_INTEGER),
  dueDate: z.iso.date(),
  language: z.enum(LANGUAGES),
});

export async function POST(request: Request) {
  try {
    if (!liveEnabled()) throw new VoiceError("unavailable", false);
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(BODY_TIMEOUT_MS)]);
    const body = await readInput(request);
    if (!body) return Response.json({ code: "general", canRetry: false }, { status: 400 });

    const { amount, dueDate, language } = body;
    const text = await buyerReminder(amount, dueDate, language, signal);
    const audio = await speak(text, language, signal);
    return Response.json({ preview: true, text, language, audio: Buffer.from(audio).toString("base64") }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

async function readInput(request: Request): Promise<z.infer<typeof input> | undefined> {
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) return;
  const reader = request.body?.getReader();
  if (!reader) return;
  const bytes = new Uint8Array(MAX_BODY_BYTES);
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (size + value.length > bytes.length) return;
      bytes.set(value, size);
      size += value.length;
    }
    const parsed = input.safeParse(JSON.parse(new TextDecoder().decode(bytes.subarray(0, size))));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  } finally {
    void reader.cancel().catch(() => {});
  }
}
