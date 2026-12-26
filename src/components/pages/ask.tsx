"use client";

import { File02Icon, Target02Icon, Calendar03Icon } from "@hugeicons/core-free-icons";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { newId, showToast, update } from "../app/store";
import { Button } from "../app/ui";
import { useApp, type AppView } from "../app/use-app";
import { Answer, Examples, usesForecast } from "../ask/answers";
import { understand, type Understood } from "../ask/understand";
import MentionDeck, { type Mention } from "../reactbits/MentionDeck";
import PromptBar from "../reactbits/PromptBar";
import ThoughtLine from "../reactbits/ThoughtLine";

const STEP_MS = 420;
const icons = { goal: Target02Icon, bill: Calendar03Icon, paper: File02Icon };

export function AskPage() {
  const view = useApp();
  return view && <Ask view={view} />;
}

function Ask({ view }: { view: AppView }) {
  const { app, state, t } = view;
  const router = useRouter();
  const [mentions, setMentions] = useState<string[]>([]);
  // Which answer is still being shown step by step, and how far it has got.
  const [working, setWorking] = useState<{ id: string; step: number } | null>(null);
  const asked = app.turns.length > 0;
  const newest = useRef<HTMLElement>(null);
  const items = useMemo(() => mentionable(view), [view]);
  const steps = [t("stepRead"), t("stepCheck"), t("stepWrite")];

  useEffect(() => {
    if (!working) return;
    const timer = setTimeout(
      () => setWorking(working.step < steps.length ? { ...working, step: working.step + 1 } : null),
      STEP_MS,
    );
    return () => clearTimeout(timer);
  }, [working, steps.length]);

  const newestId = app.turns.at(-1)?.id;
  useEffect(() => {
    newest.current?.scrollIntoView({ block: "start" });
  }, [newestId]);

  const ask = (text: string, given?: Understood) => {
    // "@New laptop" typed in the question counts the same as picking it beside the box.
    const typed = items.filter((item) => text.includes(`@${item.name}`));
    const question = typed.reduce((rest, item) => rest.replace(`@${item.name}`, item.name), text);
    const mentioned = items.filter((item) => mentions.includes(item.id) || typed.includes(item));
    const result = given ?? understand(question, { today: state.today, turns: app.turns, mentioned });
    const id = newId();
    update((draft) => {
      draft.turns.push({ id, question, mentions: mentioned.map((item) => item.id), state, result });
    });
    setMentions([]);
    setWorking(usesForecast(result) ? { id, step: 1 } : null);
  };

  return (
    <>
      <div className={`page conversation ${asked ? "" : "is-new"}`}>
        {app.turns.length === 0 && (
          <div className="page-head">
            <h1>{t("hello")}</h1>
            <p className="lead">{t("helloHelp")}</p>
          </div>
        )}
        {app.turns.map((turn, i) => {
          const last = i === app.turns.length - 1;
          const busy = working?.id === turn.id;
          const about = items.filter((item) => turn.mentions.includes(item.id));
          return (
            <article key={turn.id} className="turn" ref={last ? newest : undefined}>
              <p className="question">{turn.question}</p>
              {about.length > 0 && (
                <p className="muted small">{t("about", { x: about.map((item) => item.name).join(", ") })}</p>
              )}
              {usesForecast(turn.result) && (
                <ThoughtLine
                  label={t("working")}
                  doneLabel={t("howWorked")}
                  steps={busy ? steps.slice(0, working.step) : steps}
                  working={busy}
                  showTimer={false}
                  glyph="dot"
                  glyphColor="var(--ink)"
                  fontSize={17}
                />
              )}
              {!busy && (
                <div className="answer" aria-live={last ? "polite" : undefined}>
                  <Answer turn={turn} ask={ask} />
                </div>
              )}
            </article>
          );
        })}
        {app.turns.length > 0 && !working && (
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
          busy={working !== null}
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
          onStop={() => setWorking(null)}
          onSend={(text) => ask(text)}
          onDictate={() => showToast(t("noMic"))}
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
