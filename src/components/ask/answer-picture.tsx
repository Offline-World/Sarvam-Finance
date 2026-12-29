"use client";

import { useRouter } from "next/navigation";
import { formatMoney, type TextKey } from "@/i18n";
import { withDated } from "@/lib/money/dispatch";
import { dispatchCheck, type DispatchRequest } from "@/lib/money/dispatch-check";
import { whatIf, type Change } from "@/lib/money/explain";
import type { PurchaseRequest } from "@/lib/money/purchase";
import type { MoneyState } from "@/lib/money/types";
import { missingPapers } from "@/lib/money/orders";
import { compareSlowWeek } from "@/lib/money/slow-week";
import { Icon } from "../app/ui";
import { DispatchBoard } from "../dispatch/board";
import { paperNames } from "../dispatch/order";
import { dispatchRows } from "../dispatch/rows";
import type { Turn } from "../app/store";
import type { AppView } from "../app/use-app";
import { ChangesPicture, PurchasesPicture } from "./plans-picture";
import { SignalMark } from "./signal-mark";
import { SlowWeekPicture } from "./slow-week-picture";
import "../dispatch/dispatch.css";
import "./answer-picture.css";

/**
 * What an answer in words can be shown as. The assistant only picks the tool and its inputs. Every figure here is
 * worked out again by the money engine from those inputs and the numbers the person had when they asked.
 */
export type Picture =
  | { kind: "dispatch"; request: DispatchRequest }
  | { kind: "slowWeek"; drop?: number; payout?: number }
  | { kind: "whatIf"; change: Change }
  /** Several changes, or several things to pay for, that were compared. */
  | { kind: "ways"; changes: Change[] }
  | { kind: "purchases"; requests: PurchaseRequest[] };

export function AnswerPicture({ picture, turn, view }: { picture: Picture; turn: Turn; view: AppView }) {
  switch (picture.kind) {
    case "dispatch":
      return <DispatchPicture request={picture.request} state={turn.state} view={view} />;
    case "slowWeek":
      return <SlowWeekPicture drop={picture.drop} payout={picture.payout} state={turn.state} view={view} />;
    case "whatIf":
      return <WhatIfPicture change={picture.change} state={turn.state} view={view} />;
    case "ways":
      return <ChangesPicture changes={picture.changes} state={turn.state} view={view} />;
    case "purchases":
      return <PurchasesPicture requests={picture.requests} state={turn.state} view={view} />;
  }
}

/** Whether what the picture shows keeps the person safe, from the same sums it is drawn from. */
export function pictureIsSafe(picture: Picture, state: MoneyState): boolean | undefined {
  switch (picture.kind) {
    // Each way has its own coin, so no one word fits them all.
    case "ways":
    case "purchases":
      return undefined;
    case "dispatch": {
      const check = dispatchCheck(state, picture.request);
      return check.status === "ok" ? (check.facts.after ?? check.facts.before).short === 0 : undefined;
    }
    case "slowWeek": {
      const week = compareSlowWeek(state, picture);
      return week ? week.bufferNeeded <= 0 : undefined;
    }
    case "whatIf": {
      const { before, after } = whatIf(state, picture.change);
      return before.tightestDay && after.tightestDay ? after.staysAboveMinimum : undefined;
    }
  }
}

/** Which plan `pictureIsSafe` is about. The words beside it may describe a way out, so the heading can't leave this unsaid. */
export function pictureSubject(picture: Picture): TextKey {
  if (picture.kind === "slowWeek") return "picSlow";
  return picture.kind === "dispatch" && !picture.request.changes?.length ? "picPlanned" : "picChanged";
}

/** The next payments, what payday leaves, and what could be paid instead. */
function DispatchPicture({ request, state, view }: { request: DispatchRequest; state: MoneyState; view: AppView }) {
  const router = useRouter();
  const { t, date, app } = view;
  const check = dispatchCheck(state, request);
  if (check.status !== "ok") return null;
  const { before, after, mostToPayIfOnlyOneIsLowered: options } = check.facts;
  const plan = (request.changes ?? []).reduce(
    (changed, { id, released, ...change }) => withDated(changed, id, { ...change, ...(released !== undefined && { held: !released }) }),
    state,
  );
  const days = after ? [{ name: t("picPlanned"), day: before }, { name: t("picChanged"), day: after }] : [{ name: null, day: before }];
  const lower = !after && before.short > 0 ? options.filter(({ amount, planned }) => amount > 0 && amount < planned) : [];
  const missing = app.orders
    .filter(({ paymentId }) => (request.changes ?? []).some(({ id, released }) => released && id === paymentId))
    .flatMap((order) => missingPapers(order).map((paper) => ({ name: state.dated!.find(({ id }) => id === order.paymentId)!.name, paper })));
  return (
    <figure className="picture">
      {missing.map(({ name, paper }) => (
        <p key={paper.kind} className="picture-only">
          <Icon name="unsafe" size={18} /> {t("picOnlyIf", { n: name, p: t(paperNames[paper.kind]) })}
        </p>
      ))}
      <DispatchBoard view={view} rows={dispatchRows(plan, app.orders, request.date)} onOrder={() => router.push("/dispatch")} />
      <div className="picture-days">
        {days.map(({ name, day }) => (
          <div key={name ?? "now"}>
            <p>{name ? `${name} · ` : ""}{t("leftOn", { d: date(day.date, { day: "numeric", month: "long" }) })}</p>
            <p className="picture-amount" data-low={day.short > 0 || undefined}>{formatMoney(day.left)}</p>
            <SignalMark safe={day.short === 0} t={t} />
          </div>
        ))}
      </div>
      {lower.length > 0 && (
        // Each amount only works if the other payment stays as it is, so they are joined by "or".
        <ul className="picture-instead">
          {lower.map(({ id, name, planned, amount }, i) => (
            <li key={id}>
              {i > 0 && <b className="picture-or">{t("picOr")}</b>}
              <span>{name}</span>
              <span className="picture-bar" aria-hidden="true"><i style={{ width: `${(100 * amount) / planned}%` }} /></span>
              <strong>{t("picAtMost", { a: formatMoney(amount) })}</strong>
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}

/** The month and the tightest day, as planned and after the change, on one scale. */
function WhatIfPicture({ change, state, view }: { change: Change; state: MoneyState; view: AppView }) {
  const { t, date } = view;
  const { before, after, goalDatesIfSavingsStayTheSame: same, ifTheExtraMoneyIsAlsoSaved: saved } = whatIf(state, change);
  if (!before.tightestDay || !after.tightestDay) return null;
  const groups = [
    { name: t("picEachMonth"), minimum: 0, rows: [before, after].map((plan) => ({ amount: plan.leftEachMonthAfterSaving, note: null })) },
    { name: t("picTightest"), minimum: state.minimumBalance, rows: [before, after].map(({ tightestDay }) => ({ amount: tightestDay!.amount, note: date(tightestDay!.date) })) },
  ];
  const amounts = groups.flatMap(({ rows, minimum }) => [...rows.map(({ amount }) => amount), minimum]);
  const low = Math.min(0, ...amounts);
  const high = Math.max(1, ...amounts);
  const place = (amount: number) => (100 * (amount - low)) / (high - low);
  // Paying for something once changes one stretch of the year, not each month, so the coins and the year say it best.
  if (change.oneOff?.direction === "out") return <ChangesPicture changes={[change]} state={state} view={view} />;
  const goals = (saved ?? same).goals.filter(({ plannedDate, newDate }) => plannedDate !== newDate);
  return (
    <figure className="picture is-ways">
      <ChangesPicture changes={[change]} state={state} view={view} />
      {groups.slice(0, 1).map(({ name, minimum, rows }) => (
        <section key={name} className="picture-compare">
          <h3>{name}</h3>
          {rows.map(({ amount, note }, i) => (
            <div key={i} data-changed={i === 1 || undefined} data-low={amount < minimum || undefined}>
              <span>{t(i === 0 ? "picPlanned" : "picChanged")}{note && `, ${note}`}</span>
              <span className="picture-track" aria-hidden="true">
                <i style={{ left: `${place(Math.min(0, amount))}%`, width: `${place(Math.max(0, amount)) - place(Math.min(0, amount))}%` }} />
                {minimum > 0 && <u style={{ left: `${place(minimum)}%` }} />}
              </span>
              <strong>{formatMoney(amount)}</strong>
            </div>
          ))}
          {minimum > 0 && <p className="muted small picture-minimum">{t("minimumShort", { a: formatMoney(minimum) })}</p>}
        </section>
      ))}
      <SignalMark safe={after.staysAboveMinimum} t={t} />
      {goals.length > 0 && (
        <ul className="picture-goals">
          {goals.map(({ id, name, plannedDate, newDate }) => (
            <li key={id}>
              <span>{name}</span>
              <span><s>{date(plannedDate)}</s> <span aria-hidden="true">→</span> <strong>{newDate ? date(newDate) : t("never")}</strong></span>
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}
