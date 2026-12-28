import { useEffect, useState } from "react";
import type { Language } from "@/i18n";
import type { AppView } from "../app/use-app";
import { useVoice } from "../priya/use-voice";
import { signLifts } from "./reveal";

/** Set once she has said hello, for as long as the tab is open. */
const GREETED = "pennyflow-welcomed";
/** How fast her words come when the browser won't play sound. */
const WORD_MS = 280;

/**
 * Priya's hello on the home page. Her words appear as she says them. Browsers play sound only after a tap somewhere
 * on the site, so on a first visit the words come at the pace she speaks, silently, until "Hear Priya" is pressed.
 */
export function useGreeting(t: AppView["t"], language: Language) {
  const { say, saying, speaking, stop: hush } = useVoice(language);
  /** How far the silent words are. Infinity when they have all come, or when the voice leads. */
  const [silent, setSilent] = useState(Infinity);

  const hear = () => {
    setSilent(Infinity);
    void say("guide-hi", `${t("guideHi")} ${t("guideLine")}`);
  };
  /** All her words are on the page from here on. */
  const stop = () => {
    setSilent(Infinity);
    hush();
  };

  useEffect(() => {
    if (sessionStorage.getItem(GREETED)) return;
    let here = true;
    let words: ReturnType<typeof setInterval> | undefined;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Under the opening sign, so nobody sees them go.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!still) setSilent(0);
    void signLifts.then(() => {
      if (!here) return;
      sessionStorage.setItem(GREETED, "1");
      if (still) return;
      let count = 0;
      words = setInterval(() => {
        count += 1;
        // Read now, because the saved language is known only after the page has started.
        const all = document.querySelectorAll(".welcome .priya-word").length;
        setSilent((now) => (now === Infinity || count >= all ? Infinity : count));
        if (count >= all) clearInterval(words);
      }, WORD_MS);
    });
    return () => {
      here = false;
      clearInterval(words);
    };
  }, []);

  return { words: saying?.words ?? silent, speaking, hear, stop };
}

export type Greeting = ReturnType<typeof useGreeting>;
