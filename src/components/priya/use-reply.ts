import { useEffect, useRef, useState } from "react";
import type { Language } from "@/i18n";
import { unlockPlayer } from "@/voice/player";
import { recordingToText } from "@/voice/recorder";
import type { VoiceErrorCode } from "@/voice/shared";
import { useDictation } from "../ask/use-dictation";

type Write = (audio: Blob, language: Language, signal: AbortSignal) => Promise<{ text: string }>;
const shortAnswer: Write = (audio, language, signal) => recordingToText(audio, language, signal, true);

export type Reply = ReturnType<typeof useReply>;

/** The person's answer, spoken or typed, and what to show about it. `quiet` stops Priya while they speak. */
export function useReply(language: Language, quiet: () => void, { write = shortAnswer, onFail }: { write?: Write; onFail?: (code: VoiceErrorCode) => void } = {}) {
  const [heard, setHeard] = useState("");
  const [problem, setProblem] = useState("");
  const [typed, setTyped] = useState("");
  const [recording, setRecording] = useState(false);
  const dictation = useDictation(language, { write, onFail });
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  const failed = dictation.stage?.startsWith("error.") ?? false;
  return {
    heard,
    typed,
    setTyped,
    recording,
    setProblem,
    problem: problem || (failed ? (dictation.note ?? "") : ""),
    note: failed ? "" : (dictation.note ?? ""),
    understanding: !recording && dictation.stage === "status.understanding",
    /** Show what was said, before it is read. */
    show: (text: string) => {
      dictation.clear();
      setProblem("");
      setHeard(text);
    },
    /** Ready for the next question. */
    clear: () => {
      dictation.clear();
      setProblem("");
      setTyped("");
      setHeard("");
    },
    /** Start listening, or stop if it already is. Undefined when there is nothing to read. */
    listen: async (): Promise<string | undefined> => {
      if (recording) {
        dictation.stop();
        return undefined;
      }
      quiet();
      // The next question comes after the answer is written down, long after this tap.
      unlockPlayer();
      setProblem("");
      setHeard("");
      setRecording(true);
      const reply = await dictation.start();
      if (!here.current) return undefined;
      setRecording(false);
      // Without a reply, the reason stays on screen: nothing was heard, or there is no microphone.
      return reply?.text;
    },
  };
}
