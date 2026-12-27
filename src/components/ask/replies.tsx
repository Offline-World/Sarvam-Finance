"use client";

import { useEffect, useRef, useState } from "react";
import { localeOf, type TextKey } from "@/i18n";
import { translate } from "@/i18n/translate";
import { playAnswer, type Playback } from "@/voice/player";
import { VoiceError } from "@/voice/shared";
import type { Turn } from "../app/store";
import { Button, Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import { AnswerPicture } from "./answer-picture";
import type { PurchaseCard } from "./options";
import type { Failure } from "./understand";

/** The headline for one way to pay. */
export function cardTitle(card: PurchaseCard, { t, longDate }: Pick<AppView, "t" | "longDate">): string {
  if (card.kind === "payNow") return t(card.safe ? "yesToday" : "notToday");
  if (card.kind === "onDate" && !card.safe) return t("notOn", { d: longDate(card.payments[0].date) });
  // Another way may still be safe, so this only speaks for the one chosen.
  if (!card.safe) return `${t("falls")}.`;
  if (card.kind === "cheaper") return t("cheaper");
  if (card.kind === "emi") return t("onEmi");
  if (card.kind === "withCuts") return t("cutBack");
  return t("buyOn", { d: longDate(card.payments[0].date) });
}

interface VerdictProps {
  view: AppView;
  title: string;
  /** With the turn, the server's answer is shown in place of the reason, and can be read aloud. */
  turn?: Turn;
  children?: string;
}

/** The decision first, then why. */
export function Verdict({ view, title, turn, children }: VerdictProps) {
  const reply = turn?.reply;
  const why = reply ? undefined : children;
  return (
    <div>
      <h2 className="verdict">{title}</h2>
      {why && <p className="lead">{why}</p>}
      {reply && (
        <p className="lead" lang={reply.language}>
          {reply.text}
        </p>
      )}
      <Listen key={reply?.speech} view={view} turn={turn} text={reply?.text ?? [title, why].filter(Boolean).join(" ")} />
    </div>
  );
}

/** Reads the answer aloud with Bulbul when the server sent a copy to read, or a voice installed on this device. */
function Listen({ view: { t, language }, turn, text }: { view: AppView; turn?: Turn; text: string }) {
  const [note, setNote] = useState("");
  const [playing, setPlaying] = useState(false);
  const playback = useRef<Pick<Playback, "done" | "stop"> | null>(null);
  const spoken = turn?.reply?.language ?? language;
  useEffect(() => () => playback.current?.stop(), []);

  const speakOnDevice = async () => {
    const voices = speechSynthesis.getVoices().filter((voice) => voice.localService);
    const voice =
      voices.find((item) => item.lang.replace("_", "-") === localeOf(spoken)) ??
      voices.find((item) => item.lang.startsWith(spoken));
    if (!voice) return setNote(t("noVoice"));
    speechSynthesis.cancel();
    const speech = new SpeechSynthesisUtterance(text);
    speech.voice = voice;
    speech.lang = voice.lang;
    // Stopping ends as an error too, and either way it's over.
    const done = new Promise<void>((resolve) => {
      speech.onend = speech.onerror = () => resolve();
    });
    playback.current = { done, stop: () => speechSynthesis.cancel() };
    speechSynthesis.speak(speech);
    await done;
  };

  const listen = async () => {
    setNote("");
    if (playing) return playback.current?.stop();
    setPlaying(true);
    try {
      if (!turn?.reply?.speech) return await speakOnDevice();
      playback.current = playAnswer(turn.id, turn.reply.speech);
      await playback.current.done;
    } catch (error) {
      if (!(error instanceof VoiceError)) throw error;
      // Trying Bulbul again can't help when it is switched off or the copy has expired.
      if (error.canRetry) setNote(translate(language, `error.${error.code}`));
      else await speakOnDevice();
    } finally {
      setPlaying(false);
    }
  };

  return (
    <div className="row">
      <Button look="link" onClick={listen}>
        <Icon name={playing ? "stop" : "listen"} /> {playing ? translate(language, "action.stop") : t("listen")}
      </Button>
      <span className="muted small" role="status">
        {note}
      </span>
    </div>
  );
}

/** An answer in words alone, or a question back to the person. */
export function MessageAnswer({ turn, view }: { turn: Turn; view: AppView }) {
  if (!turn.reply) return null;
  return (
    <div className="stack">
      <p className="lead" lang={turn.reply.language}>
        {turn.reply.text}
      </p>
      {turn.reply.speech && <Listen key={turn.reply.speech} view={view} turn={turn} text={turn.reply.text} />}
      {turn.reply.asks && <p className="muted">{view.t("orType")}</p>}
      {turn.result.tool === "message" && turn.result.picture && <AnswerPicture picture={turn.result.picture} turn={turn} view={view} />}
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
