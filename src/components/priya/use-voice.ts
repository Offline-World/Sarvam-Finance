import { useCallback, useEffect, useRef, useState } from "react";
import type { Language } from "@/i18n";
import { screenLanguage } from "@/i18n/languages";
import { playAnswer, playRecording, type Playback } from "@/voice/player";
import type { SpokenRequest } from "./readback";

/** A line recorded once, in public/voice/priya. */
export type Line = "hello" | "q1" | "q2" | "q3" | "q4" | "q5" | "q6" | "q7" | "q8" | "q9" | "q10" | "unsure" | "ask" | "edit" | "which" | "much" | "right" | "more";

/** What Priya says aloud. Her words are always on screen as well, so a line that can't be played is only logged. */
export function useVoice(language: Language) {
  const [speaking, setSpeaking] = useState(false);
  const playback = useRef<Playback | null>(null);
  /** A newer line, or leaving, makes an older one give up. */
  const turn = useRef(0);

  const stop = useCallback(() => {
    turn.current += 1;
    playback.current?.stop();
    setSpeaking(false);
  }, []);
  useEffect(() => stop, [stop]);

  const play = async (start: (mine: number) => Promise<Playback | null>) => {
    stop();
    const mine = turn.current;
    setSpeaking(true);
    try {
      const next = await start(mine);
      if (!next || mine !== turn.current) return next?.stop();
      playback.current = next;
      await next.done;
    } catch (error) {
      if (mine === turn.current) console.warn("Priya couldn't be heard", error);
    } finally {
      if (mine === turn.current) setSpeaking(false);
    }
  };

  return {
    speaking,
    stop,
    say: (line: Line) => play(async () => playRecording(`/voice/priya/${screenLanguage(language)}-${line}.mp3`)),
    /** A sentence with the person's own numbers in it. */
    sayNumbers: (request: SpokenRequest) =>
      play(async (mine) => {
        const body = JSON.stringify(request);
        const response = await fetch("/api/agent/readback", { method: "POST", body });
        if (response.status === 503 || mine !== turn.current) return null;
        if (!response.ok) throw new Error(`The read-back was refused: ${response.status}`);
        const { speech } = (await response.json()) as { speech: string };
        return playAnswer(body, speech);
      }),
  };
}
