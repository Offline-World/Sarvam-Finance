"use client";

import { PlayIcon, StopIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect, useRef, useState } from "react";
import type { AppView } from "../app/use-app";
import { EXAMPLES, type Recorded } from "./example";

interface Props {
  t: AppView["t"];
  /** While the microphone is in use, nothing else speaks. */
  quiet: boolean;
}

const RECORDED: Recorded[] = ["hi", "te", "en"];

/** The same question in three languages. Each press plays its answer, recorded earlier, so the page can speak without a microphone or live AI. */
export function HearExamples({ t, quiet }: Props) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [open, setOpen] = useState<Recorded | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => () => audio.current?.pause(), []);
  useEffect(() => {
    if (quiet) audio.current?.pause();
  }, [quiet]);

  const press = (spoken: Recorded) => {
    audio.current?.pause();
    if (playing && open === spoken) return;
    setOpen(spoken);
    const recording = (audio.current = new Audio(`/voice/example-${spoken}.mp3`));
    // An earlier recording says it has stopped only after this one was asked for.
    const say = (on: boolean) => () => {
      if (audio.current === recording) setPlaying(on);
    };
    recording.onplaying = say(true);
    recording.onpause = recording.onended = say(false);
    recording.play().catch((error) => {
      // The words are on the screen either way.
      console.warn("The example couldn't be played", error);
      say(false)();
    });
  };

  return (
    <div className="hear">
      <p className="hear-note">{t("homeHear")}</p>
      <ul>
        {RECORDED.map((spoken) => {
          const on = playing && open === spoken;
          return (
            <li key={spoken}>
              <button type="button" lang={spoken} aria-pressed={on} onClick={() => press(spoken)}>
                <HugeiconsIcon icon={on ? StopIcon : PlayIcon} size={22} strokeWidth={2} aria-hidden="true" className="icon" />
                {EXAMPLES[spoken].question}
              </button>
            </li>
          );
        })}
      </ul>
      <div aria-live="polite">{open && <p className="hear-answer" lang={open}>{EXAMPLES[open].answer}</p>}</div>
    </div>
  );
}
