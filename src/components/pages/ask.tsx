"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatMoney } from "@/i18n";
import { translate } from "@/i18n/translate";
import type { PurchaseRequest } from "@/lib/money/purchase";
import { unlockPlayer } from "@/voice/player";
import { getApp, update, type Turn } from "../app/store";
import { Button, Icon } from "../app/ui";
import { useApp, type AppView } from "../app/use-app";
import { Answer } from "../ask/answers";
import { Composer, type ComposerHandle } from "../ask/composer";
import { mentionable, readMentions } from "../ask/mentions";
import { PoseNow } from "../ask/priya-pose";
import { Frame, ReadingOutNow } from "../ask/replies";
import { Starters } from "../ask/starters";
import type { Understood } from "../ask/understand";
import { useAsk } from "../ask/use-ask";
import { useReplyPlayback } from "../ask/use-reply-playback";
import { useShownTurns } from "../ask/use-shown-turns";
import { VoiceCheckLine } from "../ask/voice-check";
import { useIntro } from "../ask/use-intro";
import { Welcome, WelcomePictures } from "../ask/welcome";
import ThoughtLine from "../reactbits/ThoughtLine";
import "../ask/chat.css";

export function AskPage() {
  const view = useApp();
  return (
    <>
      <WelcomePictures />
      <Ask view={view} />
    </>
  );
}

/** What a purchase was worked out with, once its numbers were changed by hand. */
const pricedAs = ({ price, emi }: PurchaseRequest, t: AppView["t"]) =>
  emi ? t("askEmi", { a: formatMoney(price), b: formatMoney(emi.perMonth), n: emi.months }) : t("askCash", { a: formatMoney(price) });

/** One window: Priya and the answers above, and the question box as the counter she stands behind. */
function Ask({ view }: { view: AppView }) {
  const { app, t } = view;
  const router = useRouter();
  const [listening, setListening] = useState(false);
  const { intro, stop: stopGreeting } = useIntro(view, app.turns.length === 0);
  const newest = useRef<HTMLElement>(null);
  const composer = useRef<ComposerHandle>(null);
  const items = useMemo(() => mentionable(view), [view]);
  const { ask: send, retry, stop, check, workingId, reached, overLimit } = useAsk(view, items);
  const { play, speaking, telling, stopPlaying, trouble, clearTrouble } = useReplyPlayback(view.language);
  const { turns, someLeft } = useShownTurns(view, workingId);
  /** What she was reading out is in the language before. */
  const reading = useRef(stopPlaying);
  useEffect(() => { reading.current = stopPlaying; });
  useEffect(() => () => reading.current(), [view.language]);
  /** A question was just sent, and she hasn't started on its answer yet. It stays unsaid until she does. */
  const [toTell, setToTell] = useState(false);
  const noticeFor = (turn?: Turn) => (turn?.readBy === "words" ? (overLimit.has(turn.id) ? "noAiLimit" : "noAi") : undefined);
  const asked = app.turns.length > 0;

  const newestId = app.turns.at(-1)?.id;
  useEffect(() => {
    newest.current?.scrollIntoView({ block: "start" });
  }, [newestId]);

  const readReply = async (asked: Promise<string | undefined>) => {
    const id = await asked;
    const turn = getApp().turns.find((item) => item.id === id);
    setToTell(false);
    if (turn) await play(turn, true);
  };
  /** She reads every answer out as soon as it is there. */
  const ask = (text: string, given?: Understood, spoken = false) => {
    if (workingId) return;
    stopGreeting();
    stopPlaying();
    clearTrouble();
    // Phones only play sound that a tap started, and the answer arrives later.
    unlockPlayer();
    setToTell(true);
    const { question, named } = readMentions(text, items);
    const asked = send(question, named.map((item) => item.id), given, spoken ? text : undefined);
    void readReply(asked);
  };
  const retryAnswer = (turn: Turn) => {
    stopPlaying();
    clearTrouble();
    unlockPlayer();
    setToTell(true);
    void readReply(retry(turn));
  };

  return (
    <div className="chat">
      <div className="chat-log">
        {asked ? (
          <h1 className="visually-hidden">{t("ask")}</h1>
        ) : (
          <PoseNow value={listening ? "listen" : undefined}>
            <Welcome view={view} intro={intro} />
          </PoseNow>
        )}
        {turns.map((turn, i) => {
          const last = i === turns.length - 1;
          const busy = workingId === turn.id;
          const preview = check?.id === turn.id ? check : undefined;
          const told = telling?.id === turn.id ? telling : toTell && last && turn.reply?.speech ? { words: 0, stage: 0 } : undefined;
          return (
            <article key={turn.id} className="turn" ref={last ? newest : undefined} tabIndex={-1}>
              <div className="asked">
                <p className="question" data-old={turn.changed || undefined}>
                  <span>{t(turn.changed ? "askFirst" : "askYou")}</span> {turn.question}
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
              {turn.changed && turn.result.tool === "purchase" && (
                <p className="question-now">
                  <span>{t("askNow")}</span> <b>{pricedAs(turn.result.inputs, t)}</b>
                </p>
              )}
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
                <ReadingOutNow value={last && speaking ? { words: told?.words, stop: stopPlaying } : told && { words: told.words }}>
                <div className={busy ? undefined : "answer"} data-stage={told?.stage} aria-live={last ? "polite" : undefined}>
                  {!busy && <>
                    {/* Said once, where the AI stopped reading, and not again on every answer after it. */}
                    {turn.readBy === "words" && noticeFor(turn) !== noticeFor(turns[i - 1]) && (
                      <p className="muted small">{t(noticeFor(turn)!)}</p>
                    )}
                    <Answer turn={turn} ask={ask} retry={() => retryAnswer(turn)} />
                    {last && trouble && <p className="muted small" role="status">{trouble}</p>}
                  </>}
                </div>
                </ReadingOutNow>
              </PoseNow>
            </article>
          );
        })}
        {someLeft && <p className="muted small" role="status">{t("chatNotTranslated")}</p>}
      </div>
      <Composer
        ref={composer}
        view={view}
        items={items}
        placeholder={t(asked ? "phF" : "ph")}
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
      {!asked && <Starters view={view} ask={ask} intro={intro} />}
    </div>
  );
}
