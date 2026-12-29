import { z } from "zod";
import { liveEnabled } from "@/agent/live";
import { LANGUAGES } from "@/i18n/languages";
import { readAnswer, signAnswer } from "@/voice/answers";
import { errorResponse } from "@/voice/errorResponse";
import { VoiceError } from "@/voice/shared";
import { MAX_TRANSLATED, translateMessage } from "@/voice/translate";

export const maxDuration = 30;
const MAX_BODY = 40_000;
const input = z.strictObject({
  text: z.string().trim().min(1).max(MAX_TRANSLATED),
  from: z.enum(LANGUAGES),
  to: z.enum(LANGUAGES),
  /** The signed copy of an answer. Only then can the translation be read aloud, so the voice still never reads other people's text. */
  speech: z.string().max(20_000).optional(),
});

/** A chat message in, `{ text, speech? }` out. `text` is null when the translation didn't keep every amount. */
export async function POST(request: Request) {
  try {
    if (!liveEnabled()) throw new VoiceError("unavailable", false);
    const body = await request.text();
    const read = body.length > MAX_BODY ? null : input.safeParse(parse(body));
    if (!read?.success) return Response.json({ code: "general", canRetry: false }, { status: 400 });
    const { text, from, to, speech } = read.data;
    const signed = speech ? readAnswer(speech) : null;
    const translated = await translateMessage(text, from, to, request.signal);
    const canBeRead = translated && signed?.answer.trim() === text && signed.language === from;
    return Response.json({ text: translated, ...(canBeRead && { speech: signAnswer({ answer: translated, language: to }) }) }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
