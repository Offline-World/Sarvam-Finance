"use client";

import { useEffect, useRef, useState } from "react";
import { translate } from "@/i18n/translate";
import type { AppView } from "../app/use-app";
import { exampleFor } from "./example";

interface Props {
  language: AppView["language"];
  t: AppView["t"];
  /** Whether the example is on show. The board shows its rows while it is. */
  open: boolean;
  onOpen: () => void;
}

/** One question and its answer, recorded earlier, so the page can speak without a microphone or live AI. */
export function HearExample({ language, t, open, onOpen }: Props) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const { language: spoken, question, answer } = exampleFor(language);

  // Leaving the page or changing the language stops the recording, and so does asking something else, which
  // closes the example. Opening it must not, because that happens on the press that starts it.
  useEffect(() => () => audio.current?.pause(), [spoken]);
  useEffect(() => {
    if (!open) audio.current?.pause();
  }, [open]);

  const press = () => {
    if (playing) return audio.current?.pause();
    onOpen();
    const recording = (audio.current = new Audio(`/voice/example-${spoken}.mp3`));
    recording.onplaying = () => setPlaying(true);
    recording.onpause = recording.onended = () => setPlaying(false);
    recording.play().catch((error) => {
      // The words are on the screen either way.
      console.warn("The example couldn't be played", error);
      setPlaying(false);
    });
  };

  return (
    <div className="station-example">
      <button type="button" className="station-more" onClick={press}>
        {playing ? translate(language, "action.stop") : t("hearExample")}
      </button>
      {open && (
        <div aria-live="polite">
          <p className="station-example-note">{t("hearExampleNote")}</p>
          <p className="station-example-note" lang={spoken}>{question}</p>
          <p lang={spoken}>{answer}</p>
        </div>
      )}
    </div>
  );
}
