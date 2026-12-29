import { inOwnScript, sampleQuestions } from "@/i18n";
import type { ShownRole } from "@/lib/money/roles";
import { wordsOf } from "@/voice/spoken-words";
import { PEOPLE } from "../app/mode-switch";
import type { AnswerProps } from "./answer-parts";
import { greetingOf, type Intro } from "./use-intro";

/** The most useful first: a phone shows only three, and a small one two. Places in the list of sample questions, the same in every language. */
const order: Record<ShownRole, number[]> = {
  me: [0, 1, 3, 2, 4],
  delivery: [0, 4, 2, 1, 5],
  business: [0, 2, 3, 4, 5],
};

/** Questions to start from, on the front of her counter. On her first hello they come once she has said who she is talking to. */
export function Starters({ view, ask, intro }: Pick<AnswerProps<"unknown">, "view" | "ask"> & { intro?: Intro | null }) {
  const { app, language, t } = view;
  const questions = sampleQuestions(app.role, language);
  const waiting = intro ? intro.words < wordsOf(greetingOf(view)[0]).length : false;
  return (
    <ul
      className="starters"
      data-intro={intro ? "" : undefined}
      data-waiting={waiting || undefined}
      aria-label={app.mode === "sample" ? t("askOf", { n: t(PEOPLE[app.role].person) }) : t("askTry")}
    >
      {order[app.role].map((place) => (
        <li key={place}>
          <button type="button" onClick={() => ask(questions[place])}>
            {inOwnScript(questions[place], language)}
          </button>
        </li>
      ))}
    </ul>
  );
}
