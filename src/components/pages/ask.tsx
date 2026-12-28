"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { translate } from "@/i18n/translate";
import { unlockPlayer } from "@/voice/player";
import { getApp, update, type Turn } from "../app/store";
import { Button, Icon } from "../app/ui";
import { useApp, type AppView } from "../app/use-app";
import { Answer } from "../ask/answers";
import { Composer, type ComposerHandle } from "../ask/composer";
import { mentionable, readMentions } from "../ask/mentions";
import { PoseNow } from "../ask/priya-pose";
import { Frame } from "../ask/replies";
import type { Understood } from "../ask/understand";
import { useAsk } from "../ask/use-ask";
import { useReplyPlayback } from "../ask/use-reply-playback";
import { VoiceCheckLine } from "../ask/voice-check";
import { Welcome, WelcomePictures } from "../ask/welcome";
import { useVoice } from "../priya/use-voice";
import ThoughtLine from "../reactbits/ThoughtLine";
import "../ask/chat.css";

export function AskPage() {
  const view = useApp();
  return (
    <>
      <WelcomePictures />
      {view && <Ask view={view} />}
    </>
  );
}

/** She says who she is once in a visit. Browsers allow it only after a tap somewhere on the site. */
function useGreeting(language: AppView["language"], empty: boolean) {
  const { say, stop } = useVoice(language);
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
  return stop;
}

const GREETED = "pennyflow-greeted";

/** One window: Priya and the answers in the middle, and her desk with the question box at the bottom. */
function Ask({ view }: { view: AppView }) {
  const { app, t } = view;
  const router = useRouter();
  const [listening, setListening] = useState(false);
  const stopGreeting = useGreeting(view.language, app.turns.length === 0);
  const newest = useRef<HTMLElement>(null);
  const composer = useRef<ComposerHandle>(null);
  const items = useMemo(() => mentionable(view), [view]);
  const { ask: send, retry, stop, check, workingId, reached, overLimit } = useAsk(view, items);
  const { play, speaking, stopPlaying, trouble, clearTrouble } = useReplyPlayback(view.language);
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
    stopGreeting();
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
    <div className="chat">
      <div className="chat-log">
        {asked ? (
          <h1 className="visually-hidden">{t("ask")}</h1>
        ) : (
          <PoseNow value={listening ? "listen" : undefined}>
            <Welcome view={view} ask={ask} />
          </PoseNow>
        )}
        {app.turns.map((turn, i) => {
          const last = i === app.turns.length - 1;
          const busy = workingId === turn.id;
          const preview = check?.id === turn.id ? check : undefined;
          return (
            <article key={turn.id} className="turn" ref={last ? newest : undefined} tabIndex={-1}>
              <div className="asked">
                <p className="question">
                  <span>{t("askYou")}</span> {turn.question}
                </p>
                {last && (
                  <Button
                    look="link"
                    className="asked-new"
                    disabled={workingId !== undefined}
                    onClick={() => {
                      stopPlaying();
                      update((draft) => { draft.turns = []; }, t("chatCleared"));
                    }}
                  >
                    <Icon name="replay" /> <span>{t("askNew")}</span>
                  </Button>
                )}
              </div>
              <PoseNow value={last && listening ? "listen" : undefined}>
                {busy && (
                  <Frame
                    pose="think"
                    head={preview ? (
                      <VoiceCheckLine
                        check={preview}
                        t={t}
                        onYes={() => newest.current?.focus({ preventScroll: true })}
                        onChange={(question) => composer.current?.editTranscript(question)}
                      />
                    ) : (
                      <ThoughtLine
                        label={t("working")}
                        doneLabel={t("howWorked")}
                        steps={reached.map((key) => translate(view.language, key))}
                        working
                        showTimer={false}
                        glyph="dot"
                        glyphColor="var(--ink)"
                        fontSize={20}
                      />
                    )}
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
              </PoseNow>
            </article>
          );
        })}
      </div>
      <Composer
        ref={composer}
        view={view}
        items={items}
        placeholder={t(asked ? "phF" : "askOrType")}
        busy={workingId !== undefined}
        first={!asked}
        onSend={(question, spoken) => ask(question, undefined, spoken)}
        onStop={stop}
        onSpeak={() => {
          stopGreeting();
          stopPlaying();
        }}
        onListening={setListening}
        onAddPaper={() => router.push("/papers")}
      />
    </div>
  );
}
