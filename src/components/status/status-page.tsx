"use client";

import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { createPoller, FIRST, type Board, type Poller, type Refusal } from "@/status/poller";
import type { Counts, Status } from "@/status/shared";
import { Brand } from "../app/brand";
import { Button } from "../app/ui";
import { Columns } from "./columns";
import { Calls, Failures, Health, Models, OpenTabs } from "./tables";
import { ago, count, dayOf, exactTimeOf, plural, rupees, seconds, timeOf } from "./words";
import "./status.css";

export function StatusPage() {
  const [poller] = useState(createPoller);
  useEffect(() => poller.start(), [poller]);
  const board = useSyncExternalStore(poller.subscribe, poller.board, () => FIRST);
  return (
    <>
      <header className="top">
        <Brand />
        {board.phase === "shown" && (
          <button className="status-forget" type="button" onClick={() => poller.forget()}>
            Forget the key
          </button>
        )}
      </header>
      <main className="page status-page">
        {board.phase === "key" ? <KeyForm poller={poller} refused={board.refused} /> : <Shown board={board} poller={poller} />}
      </main>
    </>
  );
}

const REFUSED: Record<Refusal, string> = {
  wrong: "That isn’t the key. Copy it again from where you keep it.",
  wait: "Too many wrong keys. Wait ten minutes, then try again.",
  off: "The status page has been switched off on the server.",
};

function KeyForm({ poller, refused }: { poller: Poller; refused?: Refusal }) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    poller.enter(String(new FormData(event.currentTarget).get("key") ?? ""));
  };
  return (
    <form className="status-key" onSubmit={submit}>
      <h1>Status</h1>
      <p>Enter the key you saved as STATUS_KEY. This tab remembers it until you close it.</p>
      <label htmlFor="status-key">Key</label>
      <input id="status-key" name="key" type="password" autoComplete="off" required aria-invalid={refused ? true : undefined} aria-describedby={refused ? "status-refused" : undefined} />
      {refused && <p className="error" id="status-refused" role="alert">{REFUSED[refused]}</p>}
      <Button type="submit" look="main">Show the figures</Button>
    </form>
  );
}

/** Counts up between refreshes. Only this part redraws each second. */
function Age({ since }: { since: number }) {
  const [now, setNow] = useState(since);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);
  return <>{ago(now - since)}</>;
}

function Shown({ board, poller }: { board: Board; poller: Poller }) {
  const { status, updatedAt, trouble, idle } = board;
  if (!status || updatedAt === undefined) {
    return trouble ? (
      <div className="note" role="alert">
        <p><b>The figures couldn’t be loaded.</b> {trouble} It tries again every few seconds.</p>
      </div>
    ) : (
      <div aria-busy="true">
        <p className="visually-hidden">Loading the figures</p>
        <div className="flap-wait"><i /><i /><i /></div>
      </div>
    );
  }
  return (
    <>
      <h1>{trouble ? "The figures have stopped" : "PennyFlow is up"}</h1>
      <p className="status-when">
        Updated <Age since={updatedAt} />.{" "}
        {idle ? "Nobody has touched this page for a while, so it refreshes once a minute." : "It refreshes every 5 seconds."} Times are in India.
      </p>
      {trouble && (
        <div className="note row between" role="alert">
          <span><b>{trouble}</b> These figures are from {exactTimeOf(updatedAt)}, not from now. It keeps trying.</span>
          <Button onClick={() => void poller.refresh()}>Try now</Button>
        </div>
      )}
      <FirstRow status={status} old={Boolean(trouble)} />
      <Notes status={status} />
      {status.counts && <Charts counts={status.counts} />}
      <div className="status-panels">
        {status.counts && <Models counts={status.counts} />}
        {status.counts && (
          <div>
            <OpenTabs counts={status.counts} />
            <Failures counts={status.counts} />
          </div>
        )}
        <div>
          {status.counts && <Calls counts={status.counts} />}
          <Health status={status} />
        </div>
      </div>
    </>
  );
}

function FirstRow({ status: { counts, limit, live }, old }: { status: Status; old: boolean }) {
  const spent = counts?.spent ?? null;
  const share = spent === null ? 0 : Math.min(1, spent / limit);
  const questions = counts?.questions;
  return (
    <dl className="status-board" data-old={old || undefined}>
      <div>
        <dt>Site</dt>
        <dd className={old ? "is-bad" : "is-good"}>{old ? "No answer" : "Up"}</dd>
        <dd>{old ? "At the last try" : live ? "Live AI is on" : "Live AI is off"}</dd>
      </div>
      <div>
        <dt>Open tabs now</dt>
        <dd>{counts ? count(counts.open) : "No data"}</dd>
        <dd>Close to people, but one person can have two</dd>
      </div>
      <div>
        <dt>Views today</dt>
        <dd>{counts ? count(counts.days[counts.days.length - 1].views) : "No data"}</dd>
        <dd>Since midnight in India</dd>
      </div>
      <div>
        <dt>AI questions today</dt>
        <dd>{questions ? count(questions.asked) : "No data"}</dd>
        <dd>{questions ? `${count(questions.answered)} answered, ${count(questions.failed)} failed, ${count(questions.stopped)} stopped. ${count(questions.saved)} used a saved answer` : "Redis can’t be read"}</dd>
      </div>
      <div className="is-money">
        <dt>AI money spent</dt>
        <dd>{spent === null ? "No data" : rupees(spent)}</dd>
        <dd>
          {spent === null ? "The total can’t be read" : `of ₹${count(limit)}. ${rupees(Math.max(0, limit - spent))} left${share >= 0.8 ? ", nearly used up" : ""}`}
        </dd>
        {spent !== null && (
          <dd className="status-meter" data-high={share >= 0.8 || undefined} aria-hidden="true">
            <i style={{ transform: `scaleX(${share})` }} />
          </dd>
        )}
      </div>
    </dl>
  );
}

function Notes({ status: { counts, checks } }: { status: Status }) {
  if (!counts) return <p className="note"><b>There are no figures to show.</b> Redis: {checks.redis.detail}</p>;
  const notes = [
    counts.spent === null && "The spending total is missing from Redis, so the app refuses every paid AI call.",
    counts.full.visits && "Today’s limit for counting visits was reached, so later visits aren’t in these figures.",
    counts.full.ai && "Today’s limit for recording AI use was reached, so later questions aren’t in these figures. The money spent is still right.",
  ].filter((note) => note !== false);
  return notes.map((note) => <p className="note" key={note}>{note}</p>);
}

function Charts({ counts: { minutes, days } }: { counts: Counts }) {
  const byMinute = (value: (minute: Counts["minutes"][number]) => number | null) => minutes.map((minute) => ({ label: timeOf(minute.at), value: value(minute) }));
  return (
    <div className="status-charts">
      <Columns title="Views per minute" about="The last 60 minutes" data={byMinute(({ views }) => views)} format={count} say={(value) => plural(value, "view")} empty="No views in the last hour." />
      <Columns title="AI questions per minute" about="The last 60 minutes" data={byMinute(({ asked }) => asked)} format={count} say={(value) => plural(value, "question")} empty="No questions in the last hour." />
      <Columns title="Response time" about="Average wait for an AI answer, without saved answers" data={byMinute(({ seconds }) => seconds)} format={seconds} say={(value) => `${value.toFixed(1)} seconds`} empty="No AI answers in the last hour." />
      <Columns title="Views per day" about={`The last ${plural(days.length, "day")}`} data={days.map(({ date, views }) => ({ label: dayOf(date), value: views }))} format={count} say={(value) => plural(value, "view")} empty="No views have been counted yet." />
    </div>
  );
}
