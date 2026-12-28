import { useState, useSyncExternalStore, type ReactNode } from "react";
import { update, type Turn } from "../app/store";
import { Icon } from "../app/ui";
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

/** How the answer was reached, folded away under it: the steps, and any pictures of them. */
export function Workings({ turn: { readBy }, view: { t }, children }: { turn: Turn; view: AppView; children?: ReactNode }) {
  return (
    <details className="fold">
      <summary>{t("howWorked")}</summary>
      <ul className="workings">
        {([readBy === "ai" ? "stepAi" : "stepRead", "stepCheck", "stepWrite"] as const).map((step) => (
          <li key={step}>
            <Icon name="safe" size={18} /> {t(step)}
          </li>
        ))}
      </ul>
      {children}
    </details>
  );
}

const wide = () => matchMedia("(min-width: 700px)");
const watchWide = (changed: () => void) => {
  const query = wide();
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
};

/** Part of an answer. It is open under its title where there is room, and a button to open it on a phone. */
export function Part({ title, className = "", children }: { title: string; className?: string; children: ReactNode }) {
  const open = useSyncExternalStore(watchWide, () => wide().matches, () => true);
  if (open)
    return (
      <section className={`part ${className}`}>
        <h3>{title}</h3>
        {children}
      </section>
    );
  return (
    <details className={`fold ${className}`}>
      <summary>{title}</summary>
      {children}
    </details>
  );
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
