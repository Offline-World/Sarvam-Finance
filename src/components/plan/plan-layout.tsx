import Image from "next/image";
import { useId, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import type { ISODate } from "@/lib/money/dates";
import type { PlanChange } from "@/lib/money/plans";
import { CoinFlag } from "../app/coin-flag";
import { update } from "../app/store";
import { Button, Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import { acceptPlan } from "./accept";
import { DateLine, type LineScale, type Stop } from "./date-line";
import "./plan.css";

export interface Way {
  id: string;
  name: string;
  /** What it changes, in a few words. */
  change: string;
  safe: boolean;
  /** "Every goal in time", or what goes wrong. */
  status: string;
}

export interface Fact {
  name: string;
  value: string;
  note?: string;
}

interface Props {
  view: AppView;
  title: string;
  /** The problem in figures. */
  lead: string;
  /** Why Priya picks what she picks. */
  priya: string;
  ways: Way[];
  chosen: string;
  /** Only a way that differs from today's plan gets her tag. */
  suggested: string;
  onPick: (id: string | null) => void;
  line: { stops: Stop[]; scale: LineScale; dateName: (date: ISODate) => string };
  safe: boolean;
  /** The big line in the green or red panel. */
  big: string;
  sub: string;
  facts: Fact[];
  /** What still has to happen, under the outcome. */
  need?: ReactNode;
  /** What "Make this my plan" saves. */
  change?: PlanChange;
  /** For numbers that aren't saved here: the button that goes on from this page. */
  next?: { label: string; note: string; onPress: () => void };
}

/** The plan on screen: the one picked, or the one suggested until then. */
export function usePick<P extends { id: string }>({ plans, suggested }: { plans: P[]; suggested: string }) {
  const [picked, pick] = useState<string | null>(null);
  const plan = plans.find(({ id }) => id === picked) ?? plans.find(({ id }) => id === suggested)!;
  return [plan, pick] as const;
}

/** The question and Priya's reason, side by side on a computer. */
export function PlanHead({ view: { t }, title, lead, priya }: Pick<Props, "view" | "title" | "lead" | "priya">) {
  return (
    <>
      <div className="plan-head">
        <h1>{title}</h1>
        {lead && <p className="lead">{lead}</p>}
      </div>
      <div className="plan-priya">
        <p>
          <span className="visually-hidden">{t("priyaName")}: </span>
          {priya}
        </p>
        <Image src="/priya/listen.webp" width={278} height={400} alt="" loading="eager" unoptimized />
      </div>
    </>
  );
}

/** Pick a way, see its dates and what it does, and keep it with one press. */
export function PlanLayout({ view, title, lead, priya, ways, chosen, suggested, onPick, line, safe, big, sub, facts, need, change, next }: Props) {
  const { t } = view;
  const group = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const press = () => {
    if (next) return next.onPress();
    if (!change) return;
    flushSync(() => {
      update((draft) => acceptPlan(draft, change), t("planKept"));
      onPick(null);
    });
    // The button is gone now, so the keyboard goes on from the way that was kept, or from the result when it is the only one.
    const kept = group.current?.querySelector<HTMLInputElement>("input:checked");
    (kept ?? heading.current)?.focus({ preventScroll: true });
  };
  const action = next ?? (change && chosen !== "now" ? { label: t("planKeep"), note: t("planUntilPress") } : null);
  return (
    <section id="choice" className="plan-choice">
      <PlanHead view={view} title={title} lead={lead} priya={priya} />
      {ways.length > 1 && (
        <div ref={group} role="radiogroup" aria-label={t("planWays")} className="ways">
          {ways.map((way) => (
            <label key={way.id} className="way">
              <input
                type="radio"
                className="visually-hidden"
                name={`${id}-plan`}
                checked={way.id === chosen}
                onChange={() => onPick(way.id)}
                aria-labelledby={`${id}-${way.id}`}
                aria-describedby={`${id}-${way.id}-more`}
              />
              <span id={`${id}-${way.id}`} className="way-name">
                <span>{way.name}</span>
                {way.id === "now" && <small>{t("planToday")}</small>}
                {way.id === suggested && way.id !== "now" && <small data-pick>{t("planPriyaPick")}</small>}
              </span>
              <span id={`${id}-${way.id}-more`}>
                <span className="way-change">
                  {way.change}
                  <span className="visually-hidden">. </span>
                </span>
                <span className="way-status" data-safe={way.safe}>
                  <Icon name={way.safe ? "safe" : "unsafe"} size={18} /> {way.status}
                </span>
              </span>
            </label>
          ))}
        </div>
      )}
      <DateLine {...line} t={t} />
      <div className="plan-result" data-safe={safe}>
        <p className="visually-hidden" role="status">
          {`${big}. ${sub}`}
        </p>
        <CoinFlag safe={safe} size={168} />
        <div className="plan-outcome">
          <h2 ref={heading} tabIndex={-1}>{big}</h2>
          {sub && <p>{sub}</p>}
          {need}
          {action ? (
            <div className="plan-act">
              <Button look="main" onClick={press}>
                {action.label}
                <Icon name="next" size={22} />
              </Button>
              <p className="small">{action.note}</p>
            </div>
          ) : (
            <p className="small">{t("planIsToday")}</p>
          )}
        </div>
        <dl className="plan-facts">
          {facts.map(({ name, value, note }) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
              {note && <dd>{note}</dd>}
            </div>
          ))}
        </dl>
      </div>
      {/* On phones the button waits above the menu until the reader gets to the end of this part. */}
      {action && (
        <div className="plan-bar">
          <Button look="main" onClick={press}>
            {action.label}
          </Button>
          <p className="small">{action.note}</p>
        </div>
      )}
    </section>
  );
}
