"use client";

import { createContext, use, useEffect, useRef, useState, type ReactNode } from "react";
import { localeOf, type TextKey } from "@/i18n";
import { translate } from "@/i18n/translate";
import { playAnswer, type Playback } from "@/voice/player";
import { VoiceError, type VoiceErrorCode } from "@/voice/shared";
import type { Turn } from "../app/store";
import { Button, Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import { AnswerPicture, pictureIsSafe, pictureSubject } from "./answer-picture";
import { worded, type PurchaseCard } from "./options";
import { poseFor, PriyaPose, type Pose } from "./priya-pose";
import type { Failure } from "./understand";

/** Set around the answer she is reading out by herself. */
export interface ReadingOut {
  /** How many of its words she has said. Without it, all of them are shown. */
  words?: number;
  /** Missing until she starts. */
  stop?: () => void;
}
export const ReadingOutNow = createContext<ReadingOut | undefined>(undefined);

/** The server's sentence. While she reads it out, each word appears as she says it, in the place it will keep. */
function ReplyText({ text }: { text: string }) {
  const said = use(ReadingOutNow)?.words;
  if (said === undefined) return together(text);
  let word = 0;
  return together(text)
    .split(/(\s+)/)
    .map((part, i) =>
      /\S/.test(part) ? (
        <span key={i} className="hi-word" data-unsaid={word++ >= said || undefined}>
          {part}
        </span>
      ) : (
        part
      ),
    );
}

/** The headline for one way to pay. */
export function cardTitle(card: PurchaseCard, { t, longDate }: Pick<AppView, "t" | "longDate">): string {
  if (card.kind === "payNow") return card.safe ? worded(t, "yesToday", card) : t("notToday");
  if (card.kind === "onDate" && !card.safe) return t("notOn", { d: longDate(card.payments[0].date) });
  // Another way may still be safe, so this only speaks for the one chosen.
  if (!card.safe) return `${t("falls")}.`;
  if (card.kind === "cheaper") return t("cheaper");
  if (card.kind === "emi") return t("onEmi");
  if (card.kind === "withCuts") return t("cutBack");
  return worded(t, "buyOn", card, { d: longDate(card.payments[0].date) });
}

/**
 * What every answer starts with: the decision, and Priya beside it with the reason in her bubble. On a computer she
 * stands down the left side of the answer. On a phone she is a small picture beside the decision.
 */
export function Frame({ pose, head, children }: { pose: Pose; head?: ReactNode; children?: ReactNode }) {
  return (
    <div className="said">
      {head && <div className="said-head">{head}</div>}
      <div className="said-side">
        <div className="said-stage">
          {children && <div className="said-bubble">{children}</div>}
          <div className="said-priya">
            <PriyaPose pose={pose} />
          </div>
        </div>
      </div>
    </div>
  );
}

interface VerdictProps {
  view: AppView;
  title: string;
  /** Only where the numbers say so. Without it Priya just shows the answer. */
  safe?: boolean;
  /** With the turn, the server's answer is shown in place of the reason, and can be read aloud. */
  turn?: Turn;
  /** The coins under it give the same reason, so a phone leaves the words out. */
  saidBelow?: boolean;
  children?: string;
}

/** A line never ends between a minus sign and its amount. */
const together = (text: string) => text.replaceAll("-₹", "-\u2060₹");

/** The decision first, then why. */
export function Verdict({ view, title, safe, turn, saidBelow, children }: VerdictProps) {
  const reply = turn?.reply;
  const why = reply ? undefined : children;
  return (
    <Frame pose={poseFor(safe)} head={<h2 className="verdict">{title}</h2>}>
      {why && <p className={`lead ${saidBelow ? "is-said-below" : ""}`}>{together(why)}</p>}
      {reply && (
        <p className="lead" lang={reply.language}>
          <ReplyText text={reply.text} />
        </p>
      )}
      <Listen key={reply?.speech} view={view} turn={turn} text={reply?.text ?? [title, why].filter(Boolean).join(" ")} />
    </Frame>
  );
}

/** Reads the answer aloud with Bulbul when the server sent a copy to read, or a voice installed on this device. */
function Listen({ view: { t, language }, turn, text }: { view: AppView; turn?: Turn; text: string }) {
  const [note, setNote] = useState<VoiceErrorCode | "noVoice" | null>(null);
  const [playing, setPlaying] = useState(false);
  const playback = useRef<Pick<Playback, "done" | "stop"> | null>(null);
  const spoken = turn?.reply?.language ?? language;
  const stopReading = use(ReadingOutNow)?.stop;
  const on = playing || stopReading !== undefined;
  useEffect(() => () => playback.current?.stop(), []);

  /** False when this device has no voice for the language. */
  const speakOnDevice = async (): Promise<boolean> => {
    const voices = speechSynthesis.getVoices().filter((voice) => voice.localService);
    const voice =
      voices.find((item) => item.lang.replace("_", "-") === localeOf(spoken)) ??
      voices.find((item) => item.lang.startsWith(spoken));
    if (!voice) return false;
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
    return true;
  };

  const listen = async () => {
    setNote(null);
    if (stopReading) return stopReading();
    if (playing) return playback.current?.stop();
    setPlaying(true);
    try {
      if (!turn?.reply?.speech) {
        if (!(await speakOnDevice())) setNote("noVoice");
        return;
      }
      playback.current = playAnswer(turn.id, turn.reply.speech);
      await playback.current.done;
    } catch (error) {
      if (!(error instanceof VoiceError)) throw error;
      if (!(await speakOnDevice())) setNote(error.canRetry ? error.code : "noVoice");
    } finally {
      setPlaying(false);
    }
  };

  return (
    <div className="row">
      <Button look="link" onClick={listen}>
        <Icon name={on ? "stop" : "listen"} /> {on ? translate(language, "action.stop") : t("listen")}
      </Button>
      <span className="muted small" role="status">
        {note && (note === "noVoice" ? t(note) : translate(language, `error.${note}`))}
      </span>
    </div>
  );
}

/** Longer than this, an answer in words is a paragraph and not a headline. */
const HEADLINE = 90;

/** An answer in words alone, or a question back to the person. */
export function MessageAnswer({ turn, view }: { turn: Turn; view: AppView }) {
  const { reply, result } = turn;
  if (!reply) return null;
  const picture = result.tool === "message" ? result.picture : undefined;
  const safe = picture && pictureIsSafe(picture, turn.state);
  const long = reply.text.length > HEADLINE;
  return (
    <div className="answer-body">
      <Frame
        pose={poseFor(safe)}
        head={
          <>
            {/* The numbers have an answer of their own, and it goes first. */}
            {long && picture && safe !== undefined && <h2 className="verdict">{view.t(pictureSubject(picture))}: {view.t(safe ? "safe" : "notSafe")}</h2>}
            <p className={long ? "in-words" : "verdict"} lang={reply.language}><ReplyText text={reply.text} /></p>
            {/* Not in her bubble: the words are here, so it would hold nothing else. */}
            {reply.speech && <Listen key={reply.speech} view={view} turn={turn} text={reply.text} />}
          </>
        }
      />
      {reply.asks && <p className="muted">{view.t("orType")}</p>}
      {picture && <AnswerPicture picture={picture} turn={turn} view={view} />}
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
    <Frame
      pose="invite"
      head={
        <div className="note row between" role="alert">
          <span>{t(failures[code])}</span>
          {onRetry && <Button onClick={onRetry}>{t("retry")}</Button>}
        </div>
      }
    />
  );
}
