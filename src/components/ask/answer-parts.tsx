import { useState, type ReactNode } from "react";
import { update, type Turn } from "../app/store";
import type { AppView } from "../app/use-app";
import type { Understood } from "./understand";

type Result<T extends Understood["tool"]> = Extract<Understood, { tool: T }>;

export interface AnswerProps<T extends Understood["tool"]> {
  turn: Turn;
  result: Result<T>;
  view: AppView;
  ask: (question: string, given?: Understood) => void;
}

export function changeTurn(id: string, change: (turn: Turn) => void) {
  update((draft) => {
    const turn = draft.turns.find((item) => item.id === id);
    if (turn) change(turn);
  });
}

interface View {
  key: string;
  name: string;
  body: ReactNode;
}

/** What's behind an answer, one part at a time. Parts that don't apply are left out. */
export function Views({ label, views, start = "why" }: { label: string; views: (View | false | undefined)[]; start?: string }) {
  const [chosen, setChosen] = useState(start);
  const shown = views.filter((view) => typeof view === "object");
  const open = shown.find(({ key }) => key === chosen) ?? shown[0];
  return (
    <section className="views">
      <div className="tabs is-small" role="group" aria-label={label}>
        {shown.map(({ key, name }) => (
          <button key={key} type="button" aria-pressed={key === open.key} onClick={() => setChosen(key)}>
            {name}
          </button>
        ))}
      </div>
      <div key={open.key}>{open.body}</div>
    </section>
  );
}
