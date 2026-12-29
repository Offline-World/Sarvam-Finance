import { useCallback, useEffect, useRef, useState } from "react";
import type { Language } from "@/i18n";
import { screenLanguage } from "@/i18n/languages";
import { fetchAhead, playAnswer, playRecording, type Playback } from "@/voice/player";
import { wordsSaid } from "@/voice/spoken-words";
import type { SpokenRequest } from "./readback";

/** A line recorded once, in public/voice/priya. */
export type Line = "welcome" | "hello" | "q1" | "q2" | "q3" | "q4" | "q5" | "q6" | "q7" | "q8" | "q9" | "q10" | "minimum" | "unsure" | `ask-${"me" | "delivery" | "business" | "own"}` | "edit" | "which" | "much" | "right" | "more" | "change"
  | "role" | "week" | "staff" | "staff-day" | "supplier" | "supplier-day" | "customer" | "customer-day"
  | "guide-hi" | "guide-film" | "guide-people" | "guide-dates" | "guide-languages" | "guide-end";

/** What she is saying, so the screen shows each word as it is said and never before. */
export interface Saying {
  /** Everything on screen that belongs to this, in order. */
  texts: string[];
  /** Which of them she is on, and how many of its words have been said. */
  index: number;
  words: number;
}
interface Part {
  /** The words on screen. Without them, everything is shown at once. */
  text?: string;
  /** All that is said, when the screen shows only the start of it. */
  said?: string;
  start: (mine: number) => Promise<Playback | null>;
}
/** If no sound has started by now, the words are shown without it. */
const LATE_MS = 4_000;

/** What Priya says aloud. Her words also appear on screen, all at once if they can't be played, so a failure is only logged. */
export function useVoice(language: Language, first: string[] = []) {
  const [speaking, setSpeaking] = useState(false);
  // Hidden from the first moment, or the opening words would flash up before she starts.
  const [saying, setSaying] = useState<Saying | null>(first.length > 0 ? { texts: first, index: 0, words: 0 } : null);
  const playback = useRef<Playback | null>(null);
  /** A newer line, or leaving, makes an older one give up. */
  const turn = useRef(0);

  const stop = useCallback(() => {
    turn.current += 1;
    playback.current?.stop();
    setSpeaking(false);
    setSaying(null);
  }, []);
  useEffect(() => () => {
    turn.current += 1;
    playback.current?.stop();
  }, []);

  const play = async (parts: Part[]) => {
    stop();
    const mine = turn.current;
    const texts = parts.flatMap(({ text }) => text ?? []);
    const show = (next: Saying | null) => mine === turn.current && setSaying(next);
    setSpeaking(true);
    if (texts.length > 0) setSaying({ texts, index: 0, words: 0 });
    try {
      for (const [index, { text, said, start }] of parts.entries()) {
        /** Words already shown aren't hidden again if the sound arrives after all. */
        let gaveUp = false;
        const late = setTimeout(() => {
          gaveUp = true;
          show(null);
        }, LATE_MS);
        let frame = 0;
        try {
          const next = await start(mine);
          if (!next || mine !== turn.current) {
            next?.stop();
            return;
          }
          playback.current = next;
          if (text) {
            let shown = -1;
            const follow = () => {
              frame = requestAnimationFrame(follow);
              const at = next.at();
              if (!at) return;
              clearTimeout(late);
              const words = wordsSaid(said ?? text, at.duration, at.time);
              if (words !== shown && !gaveUp) show({ texts, index, words: (shown = words) });
            };
            follow();
          }
          await next.done;
          if (text && index + 1 < parts.length) show({ texts, index: index + 1, words: 0 });
        } finally {
          clearTimeout(late);
          cancelAnimationFrame(frame);
        }
      }
    } catch (error) {
      if (mine === turn.current) console.warn("Priya couldn't be heard", error);
    } finally {
      if (mine === turn.current) {
        setSpeaking(false);
        setSaying(null);
      }
    }
  };

  const recorded = (line: Line, text?: string, said?: string): Part => ({
    text, said, start: async () => playRecording(`/voice/priya/${screenLanguage(language)}-${line}.mp3`),
  });
  /** Signed by our server, then read aloud. Null when AI is off. */
  const signed = async (request: SpokenRequest) => {
    const body = JSON.stringify(request);
    const response = await fetch("/api/agent/readback", { method: "POST", body });
    if (response.status === 503) return null;
    if (!response.ok) throw new Error(`The read-back was refused: ${response.status}`);
    return { body, speech: ((await response.json()) as { speech: string }).speech };
  };

  return {
    speaking,
    saying,
    stop,
    /** `text` is what the screen shows of it, and `said` is all of it when that is more. */
    say: (line: Line, text?: string, said?: string) => play([recorded(line, text, said)]),
    /** A sentence with the person's own numbers in it. */
    sayNumbers: (request: SpokenRequest, text?: string, said?: string) =>
      play([{
        text,
        said,
        start: async (mine) => {
          const ready = await signed(request);
          return ready && mine === turn.current ? playAnswer(ready.body, ready.speech) : null;
        },
      }]),
    /** Her greeting, then the opening question. The question is fetched during the greeting, so there is no wait between them. */
    greet: (greeting: string, question: string) => {
      const ready = signed({ kind: "tell", language }).then(async (line) => {
        if (line) await fetchAhead(line.body, line.speech);
        return line;
      });
      // Reported when its turn comes.
      ready.catch(() => {});
      return play([recorded("welcome", greeting), {
        text: question,
        start: async (mine) => {
          const line = await ready;
          return line && mine === turn.current ? playAnswer(line.body, line.speech) : null;
        },
      }]);
    },
  };
}
