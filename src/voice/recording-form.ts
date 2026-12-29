import { liveEnabled } from "../agent/live";
import { isLanguage, type Language } from "../i18n/languages";
import { MAX_AUDIO_BYTES, MIN_AUDIO_BYTES, VoiceError } from "./shared";

/** The recording in a request, checked before any credit is spent. Null when the request isn't one of ours. */
export async function readRecording(request: Request): Promise<{ audio: File; language: Language; form: FormData } | null> {
  if (!liveEnabled()) throw new VoiceError("unavailable", false);
  if (Number(request.headers.get("content-length")) > MAX_AUDIO_BYTES + 10_000) throw new VoiceError("audioTooLong", false);
  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");
  const language = form?.get("language");
  if (!form || !(audio instanceof File) || !audio.type.startsWith("audio/") || !isLanguage(language)) return null;
  if (audio.size < MIN_AUDIO_BYTES) throw new VoiceError("notHeard", true);
  if (audio.size > MAX_AUDIO_BYTES) throw new VoiceError("audioTooLong", false);
  return { audio, language, form };
}

export const notARecording = () => Response.json({ code: "general", canRetry: false }, { status: 400 });
