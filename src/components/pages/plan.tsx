"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { formatMoney, type TextKey } from "@/i18n";
import { forecast } from "@/lib/money/forecast";
import { cashFlowSafety } from "@/lib/money/safety";
import { monthlySurplus } from "@/lib/money/savings";
import { sampleCategories } from "@/lib/money/sample";
import { firstUnsafeDay } from "../app/plan";
import { PlanEditor, type Editing } from "../app/plan-editor";
import { changesBalance, newId, update } from "../app/store";
import { Button, Field, readNumber, Safety } from "../app/ui";
import { sampleName } from "../app/sample-names";
import { useApp, type AppView } from "../app/use-app";
import { Connector } from "../plan/connector";
import { PlanChoice } from "../plan/plan-choice";
import { StartOwn } from "../priya/start";
import CometDial from "../reactbits/CometDial";
import LineSidebar from "../reactbits/LineSidebar";

const RECENT = 15;
const DIAL_STEP = 500;
const DIAL_ROUND = 5_000;
const parts: [string, TextKey][] = [
  ["choice", "planYours"],
  ["now", "moneyNow"],
  ["goals", "goalsTitle"],
  ["bills", "billsTitle"],
  ["everyday", "everyday"],
  ["minimum", "minKeep"],
];

export function PlanPage() {
  const view = useApp();
  return view && <Plan view={view} />;
}

function Plan({ view }: { view: AppView }) {
  const { app, state, t, date } = view;
  const { core } = app;
  const router = useRouter();
  const reading = useReading(parts.map(([id]) => id));
  const [editing, setEditing] = useState<Editing | null>(null);
  const edit = (target: Editing, name: string) => (
    <Button onClick={() => setEditing(target)} aria-label={`${t("edit")}: ${name}`}>
      {t("edit")}
    </Button>
  );
  const categoryName = (id: string) => sampleName(sampleCategories.find((category) => category.id === id)?.name ?? t("other"), view.language);
  const recent = [...app.entries].sort((a, b) => b.date.localeCompare(a.date)).slice(0, RECENT);
  const logExpense = () => {
    update((draft) => {
      draft.turns.push({
        id: newId(),
        question: t("logExpense"),
        mentions: [],
        state,
        result: { tool: "expense", draft: { amount: 0, category: "eating-out", date: state.today } },
      });
    });
    router.push("/ask");
  };

  return (
    <div className="page plan">
      <LineSidebar
        ariaLabel={t("plan")}
        active={parts.findIndex(([id]) => id === reading)}
        items={parts.map(([id, name]) => ({ label: t(name), href: `#${id}` }))}
        accentColor="var(--ink)"
        textColor="var(--muted)"
        markerColor="var(--edge)"
        showIndex={false}
        markerLength={28}
        markerGap={14}
        maxShift={10}
        itemGap={26}
        fontSize={1.1}
        proximityRadius={70}
      />
      <div className="plan-parts">
        <StartOwn view={view} />
        <PlanChoice view={view} onAddGoal={() => setEditing({ kind: "goal" })} />
        {app.mode === "sample" && <Connector key={app.role} view={view} />}
        <h2 className="plan-built">{t("planBuilt")}</h2>
        <Part id="now" title={t("moneyNow")} action={edit({ kind: "now" }, t("moneyNow"))}>
          <ul className="lines">
            <li>
              <span>{t("balanceOn", { d: date(core.today, { day: "numeric", month: "long" }) })}</span>
              <b>{formatMoney(core.balance)}</b>
            </li>
            <li>
              <span>
                {t("savedMonthly")}
                {app.kept.length > 0 && (
                  <small>{t("fromCuts", { a: formatMoney(state.monthlySaving - core.monthlySaving) })}</small>
                )}
              </span>
              <b>{formatMoney(state.monthlySaving)}</b>
            </li>
            <li>
              <span>{t("savingDay")}</span>
              <b>{core.savingDay}</b>
            </li>
            {/* A shop with only dated payments has no usual month. */}
            {(core.recurring.length > 0 || core.habits.length > 0) && (
              <li>
                <span>{t("surplus")}</span>
                <b>{formatMoney(monthlySurplus(state))}</b>
              </li>
            )}
          </ul>
        </Part>
        <Part
          id="goals"
          title={t("goalsTitle")}
          action={<Button onClick={() => setEditing({ kind: "goal" })}>{t("addGoal")}</Button>}
        >
          <ul className="lines">
            <li>
              <span>
                <b>{t("reserve")}</b>
                <small>
                  {t("of", { a: formatMoney(core.reserve.saved), b: formatMoney(core.reserve.target) })}.{" "}
                  {t("fillsFirst")}
                </small>
              </span>
              {edit({ kind: "reserve" }, t("reserve"))}
            </li>
            {core.goals.map((goal) => (
              <li key={goal.id}>
                <span>
                  <b>{goal.name}</b>
                  <small>
                    {t("of", { a: formatMoney(goal.saved), b: formatMoney(goal.target) })}.{" "}
                    {t("wantedBy", { d: date(goal.wantedBy) })}
                  </small>
                </span>
                {edit({ kind: "goal", id: goal.id }, goal.name)}
              </li>
            ))}
          </ul>
        </Part>
        <Part
          id="bills"
          title={t("billsTitle")}
          action={<Button onClick={() => setEditing({ kind: "bill" })}>{t("addBill")}</Button>}
        >
          <ul className="lines">
            {core.recurring.map((bill) => (
              <li key={bill.id}>
                <span>
                  <b>{bill.name}</b>
                  <small>
                    {[
                      t("dayOfMonth", { n: bill.day }),
                      bill.endsOn && t("until", { d: date(bill.endsOn) }),
                      bill.flexibility === "stoppable" && t("couldStop"),
                      bill.flexibility === "reducible" && t("couldDrop", { a: formatMoney(bill.minAmount ?? 0) }),
                      app.kept.some((cut) => cut.itemId === bill.id) && t("cutInPlan"),
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </small>
                </span>
                <b className={bill.direction === "in" ? "earned" : ""}>
                  {bill.direction === "in" ? "+" : "-"}
                  {formatMoney(bill.amount)}
                </b>
                {edit({ kind: "bill", id: bill.id }, bill.name)}
              </li>
            ))}
          </ul>
        </Part>
        <Part id="everyday" title={t("everyday")} action={<Button onClick={logExpense}>{t("logExpense")}</Button>}>
          <ul className="lines">
            {state.habits.map((habit) => (
              <li key={habit.id}>
                <span>
                  {sampleName(habit.name, view.language)}
                  {habit.flexibility === "reducible" && (
                    <small>{t("couldDrop", { a: t("aDay", { a: formatMoney(habit.minPerDay ?? 0) }) })}</small>
                  )}
                </span>
                <b>{t("aDay", { a: formatMoney(habit.perDay) })}</b>
                {app.mode === "own" && edit({ kind: "habit", id: habit.id }, sampleName(habit.name, view.language))}
              </li>
            ))}
          </ul>
          <details>
            <summary>{t("recentEntries")}</summary>
            {recent.length === 0 && <p className="muted">{t("noEntries")}</p>}
            <ul className="lines">
              {recent.map((entry) => (
                <li key={entry.id}>
                  <span>
                    {categoryName(entry.category)}
                    <small>{date(entry.date, { day: "numeric", month: "short" })}</small>
                  </span>
                  <b>-{formatMoney(entry.amount)}</b>
                  <Button
                    aria-label={`${t("delete")}: ${categoryName(entry.category)}, ${date(entry.date)}`}
                    onClick={() =>
                      update((draft) => {
                        draft.entries = draft.entries.filter(({ id }) => id !== entry.id);
                        if (changesBalance(draft, entry.date)) draft.core.balance += entry.amount;
                      }, t("entryDeleted"))
                    }
                  >
                    {t("delete")}
                  </Button>
                </li>
              ))}
            </ul>
          </details>
        </Part>
        <MinimumDial key={core.minimumBalance} view={view} />
      </div>
      {editing && <PlanEditor view={view} editing={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

/** One part of the plan: what it is and its button on the left, its rows on the right. */
function Part({ id, title, action, children }: { id: string; title: string; action: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="plan-part panel is-padded">
      <div>
        <h2>{title}</h2>
        {action}
      </div>
      <div>{children}</div>
    </section>
  );
}

/** Which part of the page is at the top of the window. */
function useReading(ids: string[]): string {
  const [reading, setReading] = useState(ids[0]);
  const key = ids.join();
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const top = entries.find((entry) => entry.isIntersecting);
        if (top) setReading(top.target.id);
      },
      { rootMargin: "-20% 0px -70% 0px" },
    );
    for (const id of key.split(",")) {
      const part = document.getElementById(id);
      if (part) observer.observe(part);
    }
    return () => observer.disconnect();
  }, [key]);
  return reading;
}

/** The balance the person never wants to go below. Turning it shows what's free before anything is saved. */
function MinimumDial({ view: { app, state, t } }: { view: AppView }) {
  const saved = app.core.minimumBalance;
  const [minimum, setMinimum] = useState(saved);
  const trial = useMemo(() => ({ ...state, minimumBalance: minimum }), [state, minimum]);
  const safe = useMemo(() => !firstUnsafeDay(trial, forecast(trial)), [trial]);
  const [wrong, setWrong] = useState(false);
  // The dial shows the most it can, and the box shows the rest.
  const typed = (text: string) => {
    const amount = readNumber(text);
    setWrong(!(amount >= 0));
    if (amount >= 0) setMinimum(Math.round(amount));
  };
  const max = Math.ceil(Math.max(20_000, saved * 1.5) / DIAL_ROUND) * DIAL_ROUND;
  return (
    <section id="minimum" className="minimum panel is-padded">
      <CometDial
        value={minimum}
        min={0}
        max={max}
        step={DIAL_STEP}
        size={220}
        sweep={280}
        thickness={10}
        cometReach={90}
        momentum={0.4}
        accent="var(--accent)"
        ink="var(--ink)"
        unit=""
        label={t("minKeep")}
        formatValue={formatMoney}
        onChange={setMinimum}
      />
      <div className="stack">
        <div>
          <h2>{t("minKeep")}</h2>
          <p className="lead">{t("minHelp")}</p>
        </div>
        <dl className="dial-result" aria-live="polite">
          <div>
            <dt>{t("free")}</dt>
            <dd>{formatMoney(cashFlowSafety(trial).safeSpendingToday)}</dd>
          </div>
          <div>
            <dt>{t("next12")}</dt>
            <dd>
              <Safety safe={safe} t={t} />
            </dd>
          </div>
        </dl>
        <Field label={t("minShort")}>
          <input
            inputMode="numeric"
            key={minimum}
            defaultValue={minimum.toLocaleString("en-IN")}
            onBlur={(event) => typed(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") typed(event.currentTarget.value);
            }}
          />
        </Field>
        <p className="error" role="alert">{wrong && t("errMinimum")}</p>
        {minimum !== saved && (
          <div className="row">
            <Button
              look="main"
              onClick={() =>
                update((draft) => {
                  draft.core.minimumBalance = minimum;
                }, t("saved"))
              }
            >
              {t("keepMinimum", { a: formatMoney(minimum) })}
            </Button>
            <Button look="link" onClick={() => setMinimum(saved)}>
              {t("cancel")}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
