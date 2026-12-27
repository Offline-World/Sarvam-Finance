"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { translate } from "@/i18n/translate";
import { OwnNumbers } from "../app/own-numbers";
import { update, type Turn } from "../app/store";
import { Button, Icon } from "../app/ui";
import { useApp, type AppView } from "../app/use-app";
import { Answer, Starters, usesForecast } from "../ask/answers";
import { Composer } from "../ask/composer";
import { mentionable, readMentions } from "../ask/mentions";
import type { Understood } from "../ask/understand";
import { useAsk } from "../ask/use-ask";
import ThoughtLine from "../reactbits/ThoughtLine";
import "../ask/chat.css";

export function AskPage() {
  const view = useApp();
  return view && <Ask view={view} />;
}

/** One window: what this is about on top, the conversation in the middle, the question box at the bottom. */
function Ask({ view }: { view: AppView }) {
  const { app, state, t, date } = view;
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const newest = useRef<HTMLElement>(null);
  const items = useMemo(() => mentionable(view), [view]);
  const { ask: send, retry, stop, workingId, reached, overLimit } = useAsk(view, items);
  const stepsFor = ({ readBy }: Turn) => [t(readBy === "ai" ? "stepAi" : "stepRead"), t("stepCheck"), t("stepWrite")];
  const noticeFor = (turn?: Turn) => (turn?.readBy === "words" ? (overLimit.has(turn.id) ? "noAiLimit" : "noAi") : undefined);
  const asked = app.turns.length > 0;

  const newestId = app.turns.at(-1)?.id;
  useEffect(() => {
    newest.current?.scrollIntoView({ block: "start" });
  }, [newestId]);

  const ask = (text: string, given?: Understood) => {
    const { question, named } = readMentions(text, items);
    send(question, named.map((item) => item.id), given);
  };

  return (
    <div className="chat panel">
      <header className="chat-top">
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
          <Button look="link" className="chat-numbers" onClick={() => setEditing(true)}>
            {t(app.mode === "sample" ? "own" : "myNumbers")}
          </Button>
        )}
        {asked && (
          <Button
            className="chat-again"
            disabled={workingId !== undefined}
            onClick={() =>
              update((draft) => {
                draft.turns = [];
              }, t("chatCleared"))
            }
          >
            <Icon name="replay" /> <span>{t("newChat")}</span>
          </Button>
        )}
      </header>
      <div className="chat-log">
        {!asked && (
          <div className="chat-empty">
            <h2 className="verdict">{t("hello")}</h2>
            <p className="lead">{t("helloHelp")}</p>
            <Starters view={view} ask={ask} />
          </div>
        )}
        {app.turns.map((turn, i) => {
          const last = i === app.turns.length - 1;
          const busy = workingId === turn.id;
          return (
            <article key={turn.id} className="turn" ref={last ? newest : undefined}>
              <p className="question">{turn.question}</p>
              {(busy || usesForecast(turn.result)) && (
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
              {!busy && (
                <div className="answer" aria-live={last ? "polite" : undefined}>
                  {/* Said once, where the AI stopped reading, and not again on every answer after it. */}
                  {turn.readBy === "words" && noticeFor(turn) !== noticeFor(app.turns[i - 1]) && (
                    <p className="muted small">{t(noticeFor(turn)!)}</p>
                  )}
                  <Answer turn={turn} ask={ask} retry={() => retry(turn)} />
                </div>
              )}
            </article>
          );
        })}
      </div>
      <Composer
        view={view}
        items={items}
        placeholder={t(asked ? "phF" : "ph")}
        busy={workingId !== undefined}
        onSend={ask}
        onStop={stop}
        onAddPaper={() => router.push("/papers")}
      />
      {editing && <OwnNumbers onClose={() => setEditing(false)} />}
    </div>
  );
}
