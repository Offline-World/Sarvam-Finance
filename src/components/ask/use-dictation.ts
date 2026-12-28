import { useCallback, useEffect, useRef, useState } from "react";
import type { Language } from "@/i18n";
import type { MessageKey } from "@/i18n/messages";
import { translate } from "@/i18n/translate";
import { recordingToText, startRecording, type Recording } from "@/voice/recorder";
import { VoiceError, type VoiceErrorCode } from "@/voice/shared";

const writeDown = (audio: Blob, language: Language, signal: AbortSignal) => recordingToText(audio, language, signal);
type Write<T> = (audio: Blob, language: Language, signal: AbortSignal) => Promise<T>;

/** Record a question and write it down, or do something else with it through `write`. The person can correct the words before sending them. */
export function useDictation<T = Awaited<ReturnType<typeof writeDown>>>(
  language: Language,
  { write = writeDown as unknown as Write<T>, onFail }: { write?: Write<T>; onFail?: (code: VoiceErrorCode) => void } = {},
) {
  const [note, setNote] = useState<MessageKey | null>(null);
  const recording = useRef<Recording | null>(null);
  const work = useRef<AbortController | null>(null);

  const cancel = useCallback(() => {
    work.current?.abort();
    recording.current?.cancel();
    recording.current = null;
  }, []);
  useEffect(() => cancel, [cancel]);

  const start = async (): Promise<T | void> => {
    const { signal } = (work.current = new AbortController());
    try {
      setNote(null);
      // Checked before asking for the microphone, so nobody records something that can't be used.
      if (!(await voiceIsOn(signal))) throw new VoiceError("unavailable", false);
      const current = await startRecording();
      if (signal.aborted) return current.cancel();
      recording.current = current;
      setNote("status.listening");
      const audio = await current.done;
      recording.current = null;
      if (!audio || signal.aborted) return;
      setNote("status.understanding");
      const heard = await write(audio, language, signal);
      setNote("status.checkText");
      return heard;
    } catch (error) {
      if (signal.aborted) return;
      if (!(error instanceof VoiceError)) console.error("Dictation failed", error);
      const code = error instanceof VoiceError ? error.code : "general";
      setNote(`error.${code}`);
      onFail?.(code);
    }
  };

  /** Finish speaking. Before the microphone is ready, this gives up instead. */
  const stop = () => {
    if (recording.current) recording.current.stop();
    else {
      cancel();
      setNote(null);
    }
  };

  /** How loud the person is right now, from 0 to 1. */
  const level = useCallback(() => recording.current?.level() ?? 0, []);

  return { start, stop, level, clear: () => setNote(null), stage: note, note: note && translate(language, note) };
}

async function voiceIsOn(signal: AbortSignal): Promise<boolean> {
  const response = await fetch("/api/agent/listen", { signal }).catch((cause) => {
    throw new VoiceError("offline", true, { cause });
  });
  return response.ok && (await response.json()).live === true;
}
