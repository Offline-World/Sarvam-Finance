import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Language } from "@/i18n";
import { canPlaySound } from "@/voice/player";
import type { AppView } from "../app/use-app";
import { useVoice } from "../priya/use-voice";
import { signLifts } from "./reveal";

/** Set once she has said hello aloud, or someone has moved on, for as long as the tab is open. */
const GREETED = "pennyflow-said-hello";
/** How fast her words come when the browser won't play sound. */
const WORD_MS = 280;
/** A tap on one of these already does something else. */
const CONTROLS = "a, button, input, select, summary, video, dialog, [role]";

/**
 * Priya speaks first: her hello starts as soon as the opening sign lifts, and her words appear as she says them.
 * Most browsers play no sound before the first tap. There the words come silently at the pace she speaks,
 * and she says them aloud at the first tap on the page that isn't on a button, or once a language is chosen.
 */
export function useGreeting(t: AppView["t"], language: Language) {
  const { say, saying, stop: hush } = useVoice(language);
  /** How far the silent words are. Infinity when they have all come, or when the voice leads. */
  const [silent, setSilent] = useState(Infinity);
  /** She has something to say, and the browser hasn't let her yet. */
  const [waiting, setWaiting] = useState(false);
  const words = useRef<ReturnType<typeof setInterval>>(undefined);

  const settle = () => {
    clearInterval(words.current);
    sessionStorage.setItem(GREETED, "1");
    setWaiting(false);
    setSilent(Infinity);
  };
  const hear = () => {
    settle();
    void say("guide-hi", `${t("guideHi")} ${t("guideLine")}`);
  };
  /** All her words are on the page from here on. */
  const stop = () => {
    settle();
    hush();
  };
  const begin = useEffectEvent(hear);

  useEffect(() => {
    if (sessionStorage.getItem(GREETED)) return;
    let here = true;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Under the opening sign, so nobody sees them go.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!still) setSilent(0);
    void signLifts.then(canPlaySound).then((can) => {
      if (!here || sessionStorage.getItem(GREETED)) return;
      if (can) return begin();
      setWaiting(true);
      if (still) return;
      let count = 0;
      words.current = setInterval(() => {
        count += 1;
        // Read now, because the saved language is known only after the page has started.
        const all = document.querySelectorAll(".hello .priya-word").length;
        setSilent(count >= all ? Infinity : count);
        if (count >= all) clearInterval(words.current);
      }, WORD_MS);
    });
    return () => {
      here = false;
      clearInterval(words.current);
    };
  }, []);

  useEffect(() => {
    if (!waiting) return;
    const tapped = ({ target }: MouseEvent) => {
      if (target instanceof Element && !target.closest(CONTROLS)) begin();
    };
    addEventListener("click", tapped);
    return () => removeEventListener("click", tapped);
  }, [waiting]);
  // Choosing a language is a tap too, and she then says hello in it.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (waiting && navigator.userActivation?.hasBeenActive) begin();
    // Only when the language changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);

  return { words: saying?.words ?? silent, waiting, hear, stop };
}

export type Greeting = ReturnType<typeof useGreeting>;
