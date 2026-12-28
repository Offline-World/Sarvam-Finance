import { ArrowRight02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { sampleQuestions } from "@/i18n";
import type { ShownRole } from "@/lib/money/roles";
import type { AnswerProps } from "./answer-parts";

/** The most useful first: a phone shows only three. Places in the list of sample questions, the same in every language. */
const order: Record<ShownRole, number[]> = {
  me: [0, 1, 3, 2, 4],
  delivery: [0, 4, 2, 1, 5],
  business: [0, 2, 3, 4, 5],
};

/** Questions to start from. */
export function Starters({ view: { app, language }, ask }: Pick<AnswerProps<"unknown">, "view" | "ask">) {
  const questions = sampleQuestions(app.role, language);
  return (
    <ul className="starters">
      {order[app.role].map((place) => (
        <li key={place}>
          <button type="button" onClick={() => ask(questions[place])}>
            {questions[place]}
            <HugeiconsIcon icon={ArrowRight02Icon} size={24} strokeWidth={2} aria-hidden="true" className="icon" />
          </button>
        </li>
      ))}
    </ul>
  );
}
