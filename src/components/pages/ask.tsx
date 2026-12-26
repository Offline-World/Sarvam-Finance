"use client";

import { File02Icon, Target02Icon, Calendar03Icon } from "@hugeicons/core-free-icons";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { translate } from "@/i18n/translate";
import { update, type Turn } from "../app/store";
import { Button } from "../app/ui";
import { useApp, type AppView } from "../app/use-app";
import { Answer, Examples, usesForecast } from "../ask/answers";
import type { Understood } from "../ask/understand";
import { useAsk } from "../ask/use-ask";
import { useDictation } from "../ask/use-dictation";
import MentionDeck, { type Mention } from "../reactbits/MentionDeck";
import PromptBar from "../reactbits/PromptBar";
import ThoughtLine from "../reactbits/ThoughtLine";

const icons = { goal: Target02Icon, bill: Calendar03Icon, paper: File02Icon };

export function AskPage() {
  const view = useApp();
  return view && <Ask view={view} />;
}

function Ask({ view }: { view: AppView }) {
  const { app, state, t, date } = view;
  const router = useRouter();
  const [mentions, setMentions] = useState<string[]>([]);
  const asked = app.turns.length > 0;
  const newest = useRef<HTMLElement>(null);
  const items = useMemo(() => mentionable(view), [view]);
  const { ask: send, retry, stop, workingId, reached } = useAsk(view, items);
  const dictation = useDictation(view.language);
  const stepsFor = ({ readBy }: Turn) => [t(readBy === "ai" ? "stepAi" : "stepRead"), t("stepCheck"), t("stepWrite")];

  const newestId = app.turns.at(-1)?.id;
  useEffect(() => {
    newest.current?.scrollIntoView({ block: "start" });
  }, [newestId]);

  const ask = (text: string, given?: Understood) => {
    // "@New laptop" typed in the question counts the same as picking it beside the box.
    const typed = items.filter((item) => text.includes(`@${item.name}`));
    const question = typed.reduce((rest, item) => rest.replace(`@${item.name}`, item.name), text);
    const mentioned = items.filter((item) => mentions.includes(item.id) || typed.includes(item));
    send(question, mentioned.map((item) => item.id), given);
    setMentions([]);
    dictation.clear();
  };

  return (
    <>
      <div className={`page conversation ${asked ? "" : "is-new"}`}>
        {app.mode === "sample" && (
          <p className="muted small">
            {t("sampleAsOf", { d: date(state.today, { day: "numeric", month: "long", year: "numeric" }) })}
          </p>
        )}
        {app.turns.length === 0 && (
          <div className="page-head">
            <h1>{t("hello")}</h1>
            <p className="lead">{t("helloHelp")}</p>
          </div>
        )}
        {app.turns.map((turn, i) => {
          const last = i === app.turns.length - 1;
          const busy = workingId === turn.id;
          const about = items.filter((item) => turn.mentions.includes(item.id));
          return (
            <article key={turn.id} className="turn" ref={last ? newest : undefined}>
              <p className="question">{turn.question}</p>
              {about.length > 0 && (
                <p className="muted small">{t("about", { x: about.map((item) => item.name).join(", ") })}</p>
              )}
              {(busy || usesForecast(turn.result)) && (
                <ThoughtLine
                  label={t("working")}
                  doneLabel={t("howWorked")}
                  steps={busy ? reached.map((key) => translate(view.language, key)) : stepsFor(turn)}
                  working={busy}
                  showTimer={false}
                  glyph="dot"
                  glyphColor="var(--ink)"
                  fontSize={17}
                />
              )}
              {!busy && (
                <div className="answer" aria-live={last ? "polite" : undefined}>
                  {turn.readBy === "words" && <p className="muted small">{t("noAi")}</p>}
                  <Answer turn={turn} ask={ask} retry={() => retry(turn)} />
                </div>
              )}
            </article>
          );
        })}
        {app.turns.length > 0 && !workingId && (
          <Button
            onClick={() =>
              update((draft) => {
                draft.turns = [];
              })
            }
          >
            {t("newChat")}
          </Button>
        )}
      </div>
      <div className={`dock ${asked ? "" : "is-new"}`}>
        <PromptBar
          key={view.language}
          placeholder={t(app.turns.length > 0 ? "phF" : "ph")}
          width={2400}
          radius={14}
          models={[]}
          efforts={[]}
          commands={[]}
          background="var(--card)"
          color="var(--ink)"
          menuBackground="var(--card)"
          busy={workingId !== undefined}
          sources={[
            { key: "add-paper", name: t("addPaper"), icon: File02Icon, attach: true },
            ...items.map((item) => ({
              key: item.id,
              name: item.name,
              description: t(item.type),
              icon: icons[item.type],
            })),
          ]}
          onAttach={() => router.push("/papers")}
          onStop={stop}
          onSend={(text) => ask(text)}
          onDictate={dictation.start}
          onDictateStop={dictation.stop}
        />
        <MentionDeck
          items={items}
          value={mentions}
          onChange={setMentions}
          placeholder={t("addMention")}
          ariaLabel={t("addMention")}
          words={{
            goal: t("goal"),
            bill: t("bill"),
            paper: t("paper"),
            none: t("noMatches"),
            full: t("limitReached"),
            remove: t("remove"),
          }}
          maxItems={3}
          width={600}
          radius={14}
          background="var(--card)"
          color="var(--ink)"
          accent="var(--ink)"
        />
        <p className="dock-note muted small" role="status">
          {dictation.note}
        </p>
      </div>
      {!asked && (
        <div className="page first-questions">
          <Examples view={view} ask={ask} />
        </div>
      )}
    </>
  );
}

/** What a question can point at: goals, bills, and papers the person has confirmed. */
function mentionable({ app, state }: AppView): Mention[] {
  return [
    ...state.goals.map(({ id, name }) => ({ id, name, type: "goal" as const })),
    ...state.recurring
      .filter((item) => item.direction === "out")
      .map(({ id, name }) => ({ id, name, type: "bill" as const })),
    ...app.papers
      .filter((paper) => paper.status === "ready")
      .map(({ id, title }) => ({ id, name: title, type: "paper" as const })),
  ];
}
