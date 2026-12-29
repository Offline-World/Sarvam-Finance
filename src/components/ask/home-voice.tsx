"use client";

import { Mic01Icon, StopIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LANGUAGE_NAMES, screenLanguage, type Language } from "@/i18n/languages";
import { translate } from "@/i18n/translate";
import { unlockPlayer } from "@/voice/player";
import { getApp, update, type Turn } from "../app/store";
import { Button, Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import { FailedAnswer } from "./replies";
import { useAsk } from "./use-ask";
import { useDictation } from "./use-dictation";
import { useReplyPlayback } from "./use-reply-playback";
import { useShownTurns } from "./use-shown-turns";
import { VoiceCheckLine } from "./voice-check";
import { VoiceModelStrip } from "./voice-model-strip";
import "./home-voice.css";

/** Where a spoken question has got to. Each one is a real event, never a timer. */
export type VoicePhase =
  | "ready" | "listening" | "writing" | "checking" | "understanding" | "calculating" | "speaking" | "answered";

export interface VoiceMoment {
  phase: VoicePhase;
  /** The question and its answer, from "speaking" onwards. `turn.result` says which card it is. */
  turn?: Turn;
}

interface Props {
  view: AppView;
  /** Called on every change, so a board or a signal can follow along. */
  onMoment?: (moment: VoiceMoment) => void;
}

/** Ask aloud, check the words, then hear the answer. The question is kept in Ask like any other. */
export function HomeVoice({ view, onMoment }: Props) {
  const { t, language } = view;
  const { ask, retry, stop, check, workingId, workingStage, reached, overLimit } = useAsk(view, []);
  const dictation = useDictation(language);
  const [recording, setRecording] = useState(false);
  const [words, setWords] = useState<string | null>(null);
  const [spoken, setSpoken] = useState<Language | null>(null);
  /** For a language the pages aren't written in: only the answer is in it. */
  const [replyIn, setReplyIn] = useState<Language | null>(null);
  const [askedId, setAskedId] = useState<string | null>(null);
  const { play, speaking, trouble, clearTrouble, stopPlaying } = useReplyPlayback(language);
  const audioZone = useRef<HTMLElement>(null);
  const here = useRef(true);
  const ring = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  const { turns } = useShownTurns(view, workingId, askedId);
  const turn = turns.find(({ id }) => id === askedId);
  const phase: VoicePhase =
    dictation.stage === "status.listening" ? "listening"
    : dictation.stage === "status.understanding" ? "writing"
    : check ? "checking"
    : workingId ? (workingStage ?? "ready")
    : words !== null ? "checking"
    : speaking ? "speaking"
    : turn ? "answered"
    : "ready";
  const settled = phase === "speaking" || phase === "answered" ? turn : undefined;
  useEffect(() => onMoment?.({ phase, turn: settled }), [onMoment, phase, settled]);

  const { level } = dictation;
  useEffect(() => {
    const element = ring.current;
    if (phase !== "listening" || !element) return;
    let frame = requestAnimationFrame(function follow() {
      element.style.setProperty("--level", level().toFixed(2));
      frame = requestAnimationFrame(follow);
    });
    return () => {
      cancelAnimationFrame(frame);
      // Otherwise the ring stays as large as the last sound.
      element.style.removeProperty("--level");
    };
  }, [phase, level]);

  const speak = async () => {
    if (recording) return dictation.stop();
    stopPlaying();
    clearTrouble();
    setRecording(true);
    const heard = await dictation.start();
    if (!here.current) return;
    setRecording(false);
    if (!heard) return;
    setAskedId(null);
    setWords(heard.text);
    setSpoken(heard.detectedLanguage);
    setReplyIn(null);
  };

  /** Wait for the answer, show it, then read it aloud. */
  const finish = async (asked: Promise<string | undefined>) => {
    // Phones only play sound that a tap started, and the answer arrives long after the tap.
    unlockPlayer();
    const id = await asked;
    const answered = getApp().turns.find((item) => item.id === id);
    if (here.current && answered) await play(answered);
  };

  const send = () => {
    const question = words?.trim();
    if (!question) return;
    setWords(null);
    dictation.clear();
    const asked = ask(question, [], undefined, question, replyIn ?? undefined);
    // Asking adds the question straight away, before any answer.
    setAskedId(getApp().turns.at(-1)!.id);
    void finish(asked);
  };

  const wholePage = spoken !== null && screenLanguage(spoken) === spoken;
  const busy = phase === "writing" || workingId !== undefined;
  return (
    <section className="home-voice" data-phase={phase} aria-label={translate(language, "action.speak")} ref={audioZone} tabIndex={-1}>
      <div className="row">
        <span className="home-voice-ring" ref={ring}>
          <button type="button" className="home-voice-mic" aria-pressed={recording} disabled={busy} onClick={speak}>
            <HugeiconsIcon icon={recording ? StopIcon : Mic01Icon} size={28} strokeWidth={2} aria-hidden="true" />
            <span>{recording ? translate(language, "action.stop") : t(settled ? "voiceAgain" : "voiceAsk")}</span>
          </button>
        </span>
        <span className="muted" role="status">
          {/* While it waits for Yes, nothing is being worked on. */}
          {check ? null : workingId ? translate(language, reached.at(-1) ?? "status.understanding") : dictation.note}
        </span>
        {workingId && <Button onClick={stop}>{t("cancel")}</Button>}
      </div>

      <VoiceModelStrip phase={phase} label={t("voiceModelSteps")} engine={t("voiceModelEngine")} />

      {words !== null && !recording && (
        <form
          className="home-voice-check"
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
        >
          <textarea
            rows={2}
            value={words}
            autoFocus
            lang={spoken ?? undefined}
            aria-label={translate(language, "status.checkText")}
            onChange={(event) => setWords(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              send();
            }}
          />
          <div className="row">
            <Button look="main" type="submit" disabled={!words.trim()}>
              {translate(language, "action.send")}
            </Button>
            {spoken && spoken !== language && (
              <Button
                lang={spoken}
                aria-pressed={wholePage ? undefined : replyIn === spoken}
                onClick={() => (wholePage ? update((draft) => { draft.language = spoken; }) : setReplyIn(replyIn === spoken ? null : spoken))}
              >
                {t("voiceAnswerIn", { x: LANGUAGE_NAMES[spoken] })}
              </Button>
            )}
          </div>
        </form>
      )}

      {check && (
        <VoiceCheckLine
          check={check}
          t={t}
          onYes={() => audioZone.current?.focus({ preventScroll: true })}
          onChange={(question) => { setAskedId(null); setWords(question); }}
        />
      )}

      {turn && (workingId || settled) && (
        <div className="home-voice-answer" aria-live="polite">
          <p className="muted">{turn.question}</p>
          {settled && <Reply turn={settled} view={view} limited={overLimit.has(settled.id)} onRetry={() => void finish(retry(settled))} />}
          {settled && settled.result.tool !== "failed" && (
            <div className="row">
              {settled.reply?.speech && (
                <Button onClick={() => (speaking ? stopPlaying() : void play(settled))}>
                  <Icon name={speaking ? "stop" : "listen"} /> {speaking ? translate(language, "action.stop") : t("listen")}
                </Button>
              )}
              <Link href="/ask">{t("voiceDetails")}</Link>
              <span className="muted small" role="status">{trouble}</span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function Reply({ turn, view, limited, onRetry }: { turn: Turn; view: AppView; limited: boolean; onRetry: () => void }) {
  if (turn.result.tool === "failed")
    return <FailedAnswer view={view} code={turn.result.code} onRetry={turn.result.canRetry ? onRetry : undefined} />;
  return (
    <>
      {/* Without a sentence, Ask has the answer on a card. */}
      {turn.reply && <p className="lead" lang={turn.reply.language}>{turn.reply.text}</p>}
      {turn.readBy === "words" && <p className="muted">{view.t(limited ? "noAiLimit" : "noAi")}</p>}
    </>
  );
}
