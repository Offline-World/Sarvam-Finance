"use client";

import { Mic01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { translate } from "@/i18n/translate";
import { unlockPlayer } from "@/voice/player";
import { OwnNumbers } from "../app/own-numbers";
import { getApp, update, type Turn } from "../app/store";
import { Button, Icon } from "../app/ui";
import { useApp, type AppView } from "../app/use-app";
import { Answer, Starters, usesForecast } from "../ask/answers";
import { Composer, type ComposerHandle } from "../ask/composer";
import { mentionable, readMentions } from "../ask/mentions";
import type { Understood } from "../ask/understand";
import { useAsk } from "../ask/use-ask";
import { useReplyPlayback } from "../ask/use-reply-playback";
import { VoiceCheckLine } from "../ask/voice-check";
import { Face } from "../priya/face";
import { Priya } from "../priya/priya";
import { canTalk } from "../priya/start";
import { useVoice } from "../priya/use-voice";
import ThoughtLine from "../reactbits/ThoughtLine";
import "../ask/chat.css";

export function AskPage() {
  const view = useApp();
  return view && <Ask view={view} />;
}

/** She says who she is once in a visit. Browsers allow it only after a tap somewhere on the site. */
function useGreeting(language: AppView["language"], empty: boolean) {
  const { say, speaking, stop } = useVoice(language);
  useEffect(() => {
    if (!empty || sessionStorage.getItem(GREETED) || !navigator.userActivation?.hasBeenActive) return;
    // After this start has settled: in development React starts everything twice, and the first one is stopped.
    const hello = setTimeout(() => {
      sessionStorage.setItem(GREETED, "1");
      void say("ask");
    });
    return () => clearTimeout(hello);
    // Only on opening the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { speaking, stop };
}

const GREETED = "pennyflow-greeted";

/** One window: what this is about on top, the conversation in the middle, the question box at the bottom. */
function Ask({ view }: { view: AppView }) {
  const { app, state, t, date } = view;
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [talking, setTalking] = useState(false);
  const greeting = useGreeting(view.language, app.turns.length === 0);
  const newest = useRef<HTMLElement>(null);
  const composer = useRef<ComposerHandle>(null);
  const items = useMemo(() => mentionable(view), [view]);
  const { ask: send, retry, stop, check, workingId, reached, overLimit } = useAsk(view, items);
  const { play, speaking, stopPlaying, trouble, clearTrouble } = useReplyPlayback(view.language);
  const stepsFor = ({ readBy }: Turn) => [t(readBy === "ai" ? "stepAi" : "stepRead"), t("stepCheck"), t("stepWrite")];
  const noticeFor = (turn?: Turn) => (turn?.readBy === "words" ? (overLimit.has(turn.id) ? "noAiLimit" : "noAi") : undefined);
  const asked = app.turns.length > 0;

  const newestId = app.turns.at(-1)?.id;
  useEffect(() => {
    newest.current?.scrollIntoView({ block: "start" });
  }, [newestId]);

  const readReply = async (asked: Promise<string | undefined>) => {
    const id = await asked;
    const turn = getApp().turns.find((item) => item.id === id);
    if (turn) await play(turn);
  };
  const ask = (text: string, given?: Understood, spoken = false) => {
    if (workingId) return;
    greeting.stop();
    stopPlaying();
    clearTrouble();
    if (spoken) unlockPlayer();
    const { question, named } = readMentions(text, items);
    const asked = send(question, named.map((item) => item.id), given, spoken ? text : undefined);
    if (spoken) void readReply(asked);
  };
  const retryAnswer = (turn: Turn) => {
    stopPlaying();
    clearTrouble();
    if (turn.result.tool === "failed" && turn.result.transcript !== undefined) {
      unlockPlayer();
      void readReply(retry(turn));
    } else void retry(turn);
  };

  return (
    <div className="chat panel">
      <header className="chat-top">
        <Face t={t} speaking={speaking || greeting.speaking} small />
        <div>
          <h1>{t("ask")}</h1>
          {app.mode === "sample" && (
            <p className="muted small">
              {t("sampleAsOf", { d: date(state.today, { day: "numeric", month: "long", year: "numeric" }) })}
            </p>
          )}
        </div>
        {/* Wide screens have this in the main menu. */}
        {!asked && (
          <Button look="link" className="chat-numbers" onClick={() => {
            if (!canTalk(app)) return setEditing(true);
            greeting.stop();
            unlockPlayer();
            setTalking(true);
          }}>
            {t(app.mode === "sample" ? "own" : "myNumbers")}
          </Button>
        )}
        {asked && (
          <Button
            className="chat-again"
            disabled={workingId !== undefined}
            onClick={() => {
              stopPlaying();
              update((draft) => { draft.turns = []; }, t("chatCleared"));
            }}
          >
            <Icon name="replay" /> <span>{t("newChat")}</span>
          </Button>
        )}
      </header>
      <div className="chat-log">
        {!asked && (
          <div className="chat-empty">
            <h2 className="verdict">{t("priyaAsk")}</h2>
            <p className="lead">{t(app.role === "business" ? "dispatchHelp" : "helloHelp")}</p>
            <Button look="main" className="chat-talk" onClick={() => composer.current?.speak()}>
              <HugeiconsIcon icon={Mic01Icon} size={22} strokeWidth={2} aria-hidden="true" /> {t("voiceAsk")}
            </Button>
            <Starters view={view} ask={ask} />
          </div>
        )}
        {app.turns.map((turn, i) => {
          const last = i === app.turns.length - 1;
          const busy = workingId === turn.id;
          const preview = check?.id === turn.id ? check : undefined;
          return (
            <article key={turn.id} className="turn" ref={last ? newest : undefined} tabIndex={-1}>
              <p className="question">{turn.question}</p>
              {!preview && (busy || usesForecast(turn.result)) && (
                <ThoughtLine
                  label={t("working")}
                  doneLabel={t("howWorked")}
                  steps={busy ? reached.map((key) => translate(view.language, key)) : stepsFor(turn)}
                  working={busy}
                  showTimer={false}
                  glyph="dot"
                  glyphColor="var(--ink)"
                  fontSize={16}
                />
              )}
              {preview && (
                <VoiceCheckLine
                  check={preview}
                  t={t}
                  onYes={() => newest.current?.focus({ preventScroll: true })}
                  onChange={(question) => composer.current?.editTranscript(question)}
                />
              )}
              <div className={busy ? undefined : "answer"} aria-live={last ? "polite" : undefined}>
                {!busy && <>
                  {/* Said once, where the AI stopped reading, and not again on every answer after it. */}
                  {turn.readBy === "words" && noticeFor(turn) !== noticeFor(app.turns[i - 1]) && (
                    <p className="muted small">{t(noticeFor(turn)!)}</p>
                  )}
                  <Answer turn={turn} ask={ask} retry={() => retryAnswer(turn)} />
                  {last && speaking && <Button look="link" onClick={stopPlaying}>{translate(view.language, "action.stop")}</Button>}
                  {last && trouble && <p className="muted small" role="status">{trouble}</p>}
                </>}
              </div>
            </article>
          );
        })}
      </div>
      <Composer
        ref={composer}
        view={view}
        items={items}
        placeholder={t(asked ? "phF" : "ph")}
        busy={workingId !== undefined}
        onSend={(question, spoken) => ask(question, undefined, spoken)}
        onStop={stop}
        onSpeak={() => {
          greeting.stop();
          stopPlaying();
        }}
        onAddPaper={() => router.push("/papers")}
      />
      {talking && <Priya onClose={() => setTalking(false)} />}
      {editing && <OwnNumbers onClose={() => setEditing(false)} />}
    </div>
  );
}
