import { useId, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import type { TextKey } from "@/i18n";
import type { PlanChange } from "@/lib/money/plans";
import { update } from "../app/store";
import { Button, Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import { acceptPlan } from "./accept";
import { PlanLine, PlanScale, type LineMark, type LineScale } from "./plan-line";
import "../dispatch/dispatch.css";
import "./plan-choice.css";

export interface PlanRow {
  id: string;
  name: string;
  details: string[];
  /** Late, short or unsafe. */
  trouble: string[];
  marks: LineMark[];
}

interface Props {
  view: AppView;
  title: string;
  help: string;
  rows: PlanRow[];
  chosen: string;
  onPick: (id: string | null) => void;
  scale: LineScale;
  legend: { letter: string; name: string }[];
  /** What the upright lines are, when their dates don't say it. */
  tickName?: string;
  /** One sentence for screen readers after each choice. */
  say: string;
  /** The big figure and what goes with it. */
  result: ReactNode;
  board: ReactNode;
  /** What "Make this my plan" saves. Without it, nothing here can be saved. */
  change?: PlanChange;
  /** Under the button. */
  after?: ReactNode;
}

/** The plan on screen: the one picked, or the one suggested until then. */
export function usePick<P extends { id: string }>({ plans, suggested }: { plans: P[]; suggested: string }) {
  const [picked, pick] = useState<string | null>(null);
  const plan = plans.find(({ id }) => id === picked) ?? plans.find(({ id }) => id === suggested)!;
  return [plan, pick] as const;
}

/** Pick a line, see what it does, and keep it with one press. */
export function PlanLayout({ view: { t }, title, help, rows, chosen, onPick, scale, legend, tickName, say, result, board, change, after }: Props) {
  const group = useRef<HTMLDivElement>(null);
  const id = useId();
  const keep = (plan: PlanChange) => {
    flushSync(() => {
      update((draft) => acceptPlan(draft, plan), t("planKept"));
      onPick(null);
    });
    // The button is gone now, so the keyboard goes on from the line that was kept.
    group.current?.querySelector<HTMLInputElement>("input:checked")?.focus();
  };
  return (
    <section id="choice" className="plan-choice">
      <div>
        <h1>{title}</h1>
        <p className="lead">{help}</p>
      </div>
      <div className="plan-room">
        <div className="plan-ways">
          <h2 id={`${id}-ways`} className="visually-hidden">{t("planWays")}</h2>
          <PlanScale scale={scale} />
          <div ref={group} role="radiogroup" aria-labelledby={`${id}-ways`} className="plan-rows">
            {rows.map((row) => (
              <label key={row.id} className="plan-row">
                <input
                  type="radio"
                  name={`${id}-plan`}
                  checked={row.id === chosen}
                  onChange={() => onPick(row.id)}
                  aria-labelledby={`${id}-${row.id}`}
                  aria-describedby={`${id}-${row.id}-more`}
                />
                <span className="plan-words">
                  <span id={`${id}-${row.id}`} className="plan-name">
                    {row.name}
                    {row.id === "now" && change && <span className="plan-yours">{t("planYours")}</span>}
                  </span>
                  <span id={`${id}-${row.id}-more`}>
                    {row.details.map((detail) => (
                      <span key={detail}>{detail}</span>
                    ))}
                    {row.trouble.map((trouble) => (
                      <span key={trouble} className="plan-trouble">
                        <Icon name="unsafe" size={16} /> {trouble}
                      </span>
                    ))}
                  </span>
                </span>
                <PlanLine scale={scale} marks={row.marks} />
              </label>
            ))}
          </div>
          <ul className="plan-legend" aria-hidden="true">
            {legend.map(({ letter, name }) => (
              <li key={letter}>
                <b>{letter}</b> {name}
              </li>
            ))}
            {tickName && (
              <li>
                <i /> {tickName}
              </li>
            )}
          </ul>
        </div>
        <div className="plan-result">
          <p className="visually-hidden" role="status">
            {say}
          </p>
          {result}
          {change && chosen !== "now" && (
            <>
              <Button look="main" onClick={() => keep(change)}>
                {t("planKeep")}
              </Button>
              <p className="muted">{t("tryingNote")}</p>
            </>
          )}
          {after}
        </div>
        <div className="plan-board">{board}</div>
      </div>
    </section>
  );
}

/** A figure for the chosen plan, and what it is now when that differs. */
export function PlanFacts({ items }: { items: { name: string; value: string; note?: string | false }[] }) {
  return (
    <dl className="plan-facts">
      {items.map(({ name, value, note }) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>
            {value}
            {note && <small>{note}</small>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export type BoardTone = "today" | "clears" | "onTime" | "tooLow";

/** The plain black board, for rows that aren't in Dispatch. */
export function PlanBoard({ t, caption, about, rows }: {
  t: AppView["t"];
  caption: string;
  /** What the second column holds. */
  about: TextKey;
  rows: { id: string; when: string; name: string; amount: string; status: string; tone: BoardTone }[];
}) {
  return (
    <div className="dispatch-board">
      <table>
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr>
            {(["boardDate", about, "boardRupees", "boardStatus"] as const).map((key) => (
              <th key={key} scope="col">
                {t(key)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} data-status={row.tone}>
              <td>{row.when}</td>
              <th scope="row">{row.name}</th>
              <td>{row.amount}</td>
              <td>{row.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
