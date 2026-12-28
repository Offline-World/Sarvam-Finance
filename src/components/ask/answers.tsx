"use client";

import Link from "next/link";
import { useMemo } from "react";
import { formatMoney, type TextKey } from "@/i18n";
import { forecast, isSafe, lowestPoint } from "@/lib/money/forecast";
import { forecastSaving } from "@/lib/money/goals";
import { possibleCuts } from "@/lib/money/savings";
import { BalanceChart } from "../app/balance-chart";
import { GoalList } from "../app/goal-list";
import { confirmedPaper, paperNames, paperWith } from "../app/payslip";
import { nextYear, spendingItems, spendingRoom } from "../app/plan";
import { SavingPlanner } from "../app/saving-planner";
import { withSampleNames } from "../app/sample-names";
import type { Turn } from "../app/store";
import { BigAmount, Button, Section } from "../app/ui";
import { useApp } from "../app/use-app";
import { Part, Views, Workings, type AnswerProps } from "./answer-parts";
import { BreakAnswer } from "./break-answer";
import { DailyBalance } from "./daily-balance";
import { ExpenseAnswer } from "./expense-answer";
import { MoneyStory } from "./money-story";
import { Outcome } from "./outcome";
import { PurchaseAnswer } from "./purchase-answer";
import { FailedAnswer, Frame, MessageAnswer, Verdict } from "./replies";
import { Starters } from "./starters";
import { yearStory } from "./story";
import { answerClarify, type Understood } from "./understand";

export function Answer({ turn, ask, retry }: { turn: Turn; ask: AnswerProps<"unknown">["ask"]; retry: () => void }) {
  const view = useApp();
  if (!view) return null;
  const { result } = turn;
  // The question keeps the numbers it was asked with. Their names follow the page's language.
  const shown = view.app.mode === "sample" ? { ...turn, state: withSampleNames(turn.state, view.language) } : turn;
  const shared = { turn: shown, view, ask };
  switch (result.tool) {
    case "purchase":
      return <PurchaseAnswer {...shared} result={result} />;
    case "break":
      return <BreakAnswer {...shared} result={result} />;
    case "savings":
      return <SavingsAnswer {...shared} />;
    case "bill":
      return <BillAnswer {...shared} result={result} />;
    case "forecast":
      return <ForecastAnswer {...shared} />;
    case "goals":
      return <GoalsAnswer {...shared} result={result} />;
    case "document":
      return <PaperAnswer {...shared} result={result} />;
    case "expense":
      return <ExpenseAnswer {...shared} result={result} />;
    case "clarify":
      return <ClarifyAnswer {...shared} result={result} />;
    case "message":
      return <MessageAnswer turn={turn} view={view} />;
    case "failed":
      return <FailedAnswer code={result.code} onRetry={result.canRetry ? retry : undefined} view={view} />;
    default:
      return <UnknownAnswer {...shared} />;
  }
}

function SavingsAnswer({ turn, view }: Pick<AnswerProps<"savings">, "turn" | "view">) {
  const { t, state } = view;
  // The planner below follows the plan as it changes. The sentence only fits the numbers it was written for.
  const unchanged = JSON.stringify(state) === JSON.stringify(turn.state);
  const top = possibleCuts(state)
    .sort((a, b) => b.savedPerMonth - a.savedPerMonth)
    .at(0);
  return (
    <div className="stack">
      <Verdict
        view={view}
        turn={unchanged ? turn : undefined}
        title={top ? t("saveV", { n: top.name }) : t(view.app.kept.length > 0 ? "noCuts" : "noFlex")}
      >
        {top
          ? t("saveWhy", { a: formatMoney(top.savedPerMonth) })
          : t(view.app.kept.length > 0 ? "noCutsHelp" : "noFlexHelp")}
      </Verdict>
      <SavingPlanner view={view} />
      <Workings turn={turn} view={view} />
    </div>
  );
}

/** "What about @Gym?" shows what the bill costs and what stopping it would do. */
function BillAnswer({ turn, result, view }: AnswerProps<"bill">) {
  const { state } = turn;
  const { t } = view;
  const before = useMemo(() => forecastSaving(state), [state]);
  const item = spendingItems(state).find(({ id }) => id === result.itemId);
  if (!item) return <Verdict view={view} title={t("billGone")} />;
  const without = forecastSaving(state, { monthlySaving: Math.floor(state.monthlySaving + item.perMonth) });
  return (
    <div className="answer-body">
      <Verdict view={view} title={t("billV", { n: item.name, a: formatMoney(item.perMonth) })}>
        {t("billWhy")}
      </Verdict>
      <Section>
        <h3>{t("billWithout", { n: item.name })}</h3>
        <GoalList view={view} state={state} saving={without} before={before} wide />
      </Section>
      <Workings turn={turn} view={view} />
    </div>
  );
}

function ForecastAnswer({ turn, view }: Pick<AnswerProps<"forecast">, "turn" | "view">) {
  const { state } = turn;
  const { t, longDate } = view;
  const days = useMemo(() => forecast(state), [state]);
  const room = useMemo(() => spendingRoom(state), [state]);
  const lowest = lowestPoint(nextYear(state, days));
  const safe = isSafe(state, days);
  const title = t(safe ? "okV" : "okNo");
  return (
    <div className="answer-body">
      <Verdict view={view} turn={turn} title={title} safe={safe} saidBelow>
        {t("okWhy", {
          a: formatMoney(Math.floor(lowest.low)),
          d: longDate(lowest.date),
          m: formatMoney(state.minimumBalance),
        })}
      </Verdict>
      <div className="outcomes">
        <Outcome view={view} safe={safe} title={t("tightestDay")} lowest={{ date: lowest.date, amount: lowest.low }} state={state} />
      </div>
      <Section>
        <h3>{t("free")}</h3>
        <BigAmount amount={room.free} />
        {room.free > 0 && room.laterWarning && (
          <p>{t("spendWarning", { l: formatMoney(room.laterWarning.amount), d: longDate(room.laterWarning.date) })}</p>
        )}
      </Section>
      <Part title={t("dailyBalance")} className="card">
        <DailyBalance view={view} state={state} lines={[{ name: t("viewBalance"), safe, days }]} />
      </Part>
      <Workings turn={turn} view={view}>
        <Views
          label={title}
          views={[
            { key: "why", name: t("viewWhy"), body: <MoneyStory story={yearStory(state, days, view)} view={view} /> },
            { key: "balance", name: t("viewBalance"), body: <BalanceChart view={view} state={state} days={days} /> },
          ]}
        />
      </Workings>
    </div>
  );
}

function GoalsAnswer({ turn, result: { goalId }, view }: Pick<AnswerProps<"goals">, "turn" | "result" | "view">) {
  const { state, mentions } = turn;
  const { t, date } = view;
  const saving = useMemo(() => forecastSaving(state), [state]);
  const asked = saving.goals.filter((goal) => goalId === undefined || goal.id === goalId);
  const reached = asked.filter((goal) => goal.reachedOn !== null);
  const first =
    reached.find((goal) => mentions.includes(goal.id)) ??
    reached.sort((a, b) => a.reachedOn!.localeCompare(b.reachedOn!)).at(0);
  const missed = goalId === undefined ? t("noGoalDate") : `${asked[0]?.name}: ${t("never")}`;
  return (
    <div className="answer-body">
      <Verdict view={view} turn={turn} title={first ? t("goalV", { n: first.name, d: date(first.reachedOn) }) : missed}>
        {first
          ? t("goalWhy", { a: formatMoney(state.monthlySaving), d: date(saving.reserveFullOn) })
          : t("noGoalDateHelp")}
      </Verdict>
      <Section>
        <h3>{t("goals")}</h3>
        <GoalList view={view} state={state} saving={saving} wide />
      </Section>
      <Workings turn={turn} view={view} />
    </div>
  );
}

function PaperAnswer({ turn, result, view }: AnswerProps<"document">) {
  const { t, app } = view;
  const { field, paperId } = result;
  const ready = paperId
    ? app.papers.find((paper) => paper.id === paperId && paper.status === "ready")
    : paperWith(app, field, result);
  const value = ready?.fields[field];
  const name = t(paperNames[field]);
  if (!value && confirmedPaper(app))
    return (
      <Verdict view={view} title={t("notOnPaper", { f: name })}>
        {t("notOnPaperWhy")}
      </Verdict>
    );
  if (!ready || !value) {
    const waiting = app.papers.length > 0;
    return (
      <div className="stack">
        <Verdict view={view} title={t(waiting ? "checkFirst" : "needPaper")}>
          {t(waiting ? "checkFirstWhy" : "needPaperWhy")}
        </Verdict>
        <div>
          <Link className="button button-main" href="/papers">
            {t("openPapers")}
          </Link>
        </div>
      </div>
    );
  }
  return (
    <Verdict
      view={view}
      turn={turn}
      title={t("docV", {
        // "Basic pay" becomes "basic pay" inside a sentence. "HRA" and "TDS" stay as they are.
        f: name.replace(/^[A-Z](?=[a-z])/, (letter) => letter.toLowerCase()),
        a: formatMoney(Number(value)),
      })}
    >
      {t(ready.sample || ready.read ? "docWhy" : "docTyped", { t: ready.title })}
    </Verdict>
  );
}

function ClarifyAnswer({ result: { about, choices }, view, ask }: AnswerProps<"clarify">) {
  const { t, state } = view;
  const question = { price: "askPrice", need: "askNeed", spent: "askSpent", purpose: "askPurpose" } as const;
  const buttons =
    about.missing === "purpose"
      ? (
          [
            ["purposeBuy", { tool: "purchase", inputs: { price: about.amount }, wantsEmi: false }],
            ["purposeUrgent", { tool: "break", inputs: { type: "urgent", amount: about.amount } }],
            [
              "purposeSpent",
              { tool: "expense", draft: { amount: about.amount, category: "other", date: state.today } },
            ],
          ] satisfies [TextKey, Understood][]
        ).map(([key, given]) => ({ label: t(key), given }))
      : choices.map((amount) => ({ label: formatMoney(amount), given: answerClarify(about, amount) }));
  return (
    <div className="stack">
      <Frame pose="invite" head={<h2 className="verdict">{t(question[about.missing])}</h2>} />
      <div className="row">
        {buttons.map(({ label, given }) => (
          <Button key={label} onClick={() => ask(label, given)}>
            {label}
          </Button>
        ))}
      </div>
      <p className="muted">{t("orType")}</p>
    </div>
  );
}

function UnknownAnswer({ view, ask }: Pick<AnswerProps<"unknown">, "view" | "ask">) {
  return (
    <div className="stack">
      <Verdict view={view} title={view.t("cantHelp")}>
        {view.t("cantHelpWhy")}
      </Verdict>
      <Starters view={view} ask={ask} />
    </div>
  );
}
