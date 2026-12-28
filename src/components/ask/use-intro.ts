import { useEffect, useLayoutEffect, useState } from "react";
import { wordsOf } from "@/voice/spoken-words";
import { PEOPLE } from "../app/mode-switch";
import type { AppView } from "../app/use-app";
import { useVoice } from "../priya/use-voice";

/** Set once she has said hello, for as long as the tab is open. The script in the root layout reads it too. */
const GREETED = "pennyflow-greeted";
/** Long enough for her to arrive before she speaks. */
const ARRIVE_MS = 600;
/** How fast her words come when the browser won't play sound. */
const WORD_MS = 280;

/** Her three sentences, the same on screen and in her recording. */
export function greetingOf({ app, t }: AppView): [string, string, string] {
  const hi = app.mode === "sample" ? t("askHi", { n: t(PEOPLE[app.role].person) }) : t("askHiOwn");
  return [hi, t("askIam"), t("askBefore")];
}

export interface Intro {
  /** How many words of her greeting have been said. */
  words: number;
}

/**
 * The first time Ask is opened in a visit, Priya comes in and introduces herself. After that she is simply there.
 * Browsers play sound only after a tap somewhere on the site; without one her words still appear, silently.
 */
export function useIntro(view: AppView, empty: boolean): { intro: Intro | null; stop: () => void } {
  const { say, stop, saying } = useVoice(view.language);
  const [first, setFirst] = useState(false);
  /** Null until she starts. Then how far the silent words are, or Infinity when the voice leads. */
  const [silent, setSilent] = useState<number | null>(null);

  // Before the page is shown, and only in the browser, which is where the visit is remembered.
  // Next keeps a page alive after you leave it, so this runs again each time Ask comes back.
  useLayoutEffect(() => {
    delete document.documentElement.dataset.meetPriya;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFirst(empty && !sessionStorage.getItem(GREETED));
    // Only when the page is shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!first || sessionStorage.getItem(GREETED)) return;
    let words: ReturnType<typeof setInterval> | undefined;
    // After this start has settled: in development React starts everything twice, and the first one is stopped.
    const hello = setTimeout(() => {
      sessionStorage.setItem(GREETED, "1");
      const text = greetingOf(view).join(" ");
      if (navigator.userActivation?.hasBeenActive) {
        setSilent(Infinity);
        void say(`ask-${view.app.mode === "sample" ? view.app.role : "own"}`, text);
        return;
      }
      const all = wordsOf(text).length;
      let count = 0;
      setSilent(0);
      words = setInterval(() => {
        setSilent(++count);
        if (count >= all) clearInterval(words);
      }, WORD_MS);
    }, ARRIVE_MS);
    return () => {
      clearTimeout(hello);
      clearInterval(words);
    };
    // Once, with what the page showed when she arrived.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [first]);

  // Once her voice has finished, or was stopped, every word stays.
  const words = silent === null ? 0 : silent === Infinity ? (saying?.words ?? Infinity) : silent;
  return { intro: first ? { words } : null, stop };
}
