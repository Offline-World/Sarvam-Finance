"use client";

import { useEffect, useRef, useState } from "react";
import { localeOf, type TextKey } from "@/i18n";
import { translate } from "@/i18n/translate";
import { playAnswer, type Playback } from "@/voice/player";
import { VoiceError } from "@/voice/shared";
import type { Turn } from "../app/store";
import { Button, Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import type { Failure } from "./understand";

interface VerdictProps {
  view: AppView;
  title: string;
  /** With the turn, the server's sentence is shown and can be read aloud. */
  turn?: Turn;
  /** Keep the reason beside the server's sentence, where the sentence doesn't cover it. */
  keepWhy?: boolean;
  children?: string;
}

/** The decision first, then why. */
export function Verdict({ view, title, turn, keepWhy, children }: VerdictProps) {
  const reply = turn?.reply;
  const why = reply && !keepWhy ? undefined : children;
  return (
    <div className="answer-head">
      <h2 className="verdict">{title}</h2>
      <div>
        {why && <p className="lead">{why}</p>}
        {reply && (
          <p className="lead" lang={reply.language}>
            {reply.text}
          </p>
        )}
        <Listen key={reply?.speech} view={view} turn={turn} text={reply?.text ?? [title, why].filter(Boolean).join(" ")} />
      </div>
    </div>
  );
}

/** Reads the answer aloud with Bulbul when the server sent a copy to read, or a voice installed on this device. */
function Listen({ view: { t, language }, turn, text }: { view: AppView; turn?: Turn; text: string }) {
  const [note, setNote] = useState("");
  const [playing, setPlaying] = useState(false);
  const playback = useRef<Playback | null>(null);
  const spoken = turn?.reply?.language ?? language;
  useEffect(() => () => playback.current?.stop(), []);

  const speakOnDevice = () => {
    const voices = speechSynthesis.getVoices().filter((voice) => voice.localService);
    const voice =
      voices.find((item) => item.lang.replace("_", "-") === localeOf(spoken)) ??
      voices.find((item) => item.lang.startsWith(spoken));
    if (!voice) return setNote(t("noVoice"));
    speechSynthesis.cancel();
    const speech = new SpeechSynthesisUtterance(text);
    speech.voice = voice;
    speech.lang = voice.lang;
    speechSynthesis.speak(speech);
  };

  const listen = async () => {
    setNote("");
    if (playing) return playback.current?.stop();
    if (!turn?.reply?.speech) return speakOnDevice();
    setPlaying(true);
    try {
      playback.current = playAnswer(turn.id, turn.reply.speech);
      await playback.current.done;
    } catch (error) {
      if (!(error instanceof VoiceError)) throw error;
      // Trying Bulbul again can't help when it is switched off or the copy has expired.
      if (error.canRetry) setNote(translate(language, `error.${error.code}`));
      else speakOnDevice();
    } finally {
      setPlaying(false);
    }
  };

  return (
    <div className="row">
      <Button onClick={listen} aria-pressed={playing}>
        <Icon name={playing ? "stop" : "listen"} /> {playing ? translate(language, "action.stop") : t("listen")}
      </Button>
      <span className="muted small" role="status">
        {note}
      </span>
    </div>
  );
}

/** A question back to the person, or something the app can't work out. */
export function MessageAnswer({ turn, view: { t } }: { turn: Turn; view: AppView }) {
  if (!turn.reply) return null;
  return (
    <div className="stack">
      <p className="lead" lang={turn.reply.language}>
        {turn.reply.text}
      </p>
      {turn.reply.asks && <p className="muted">{t("orType")}</p>}
    </div>
  );
}

const failures: Record<Failure, TextKey> = {
  interrupted: "failInterrupted",
  offline: "failOffline",
  model: "failModel",
  general: "failGeneral",
  tooLong: "failTooLong",
};

export function FailedAnswer({ code, onRetry, view: { t } }: { code: Failure; onRetry?: () => void; view: AppView }) {
  return (
    <div className="note row between" role="alert">
      <span>{t(failures[code])}</span>
      {onRetry && <Button onClick={onRetry}>{t("retry")}</Button>}
    </div>
  );
}
