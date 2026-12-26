"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { formatMoney, localeOf, sampleQuestions, type TextKey } from "@/i18n";
import { planBreak, type BreakType, type Taken } from "@/lib/money/breaks";
import { forecast, isSafe, lowestPoint, spareMoney } from "@/lib/money/forecast";
import { forecastSaving } from "@/lib/money/goals";
import type { PurchaseRequest } from "@/lib/money/purchase";
import { possibleCuts } from "@/lib/money/savings";
import { sampleCategories } from "@/lib/money/sample";
import { BalanceChart } from "../app/balance-chart";
import { GoalList } from "../app/goal-list";
import { moneyState, nextYear, spendingItems } from "../app/plan";
import { SavingPlanner } from "../app/saving-planner";
import { getApp, newId, showToast, update, type Turn } from "../app/store";
import { BigAmount, Button, Field, Icon, readNumber, Safety, Section, Select } from "../app/ui";
import { useApp, type AppView } from "../app/use-app";
import { optionDetail, optionName, purchaseCards, purchaseVerdict, sharedDomain } from "./options";
import { MoneyStory } from "./money-story";
import { breakStory, purchaseStory, yearStory } from "./story";
import { answerClarify, type Understood } from "./understand";

/** Answers that come from the 12-month forecast, so the page can show how they were worked out. */
export const usesForecast = ({ tool }: Understood) =>
  ["purchase", "break", "savings", "forecast", "goals", "bill"].includes(tool);

type Result<T extends Understood["tool"]> = Extract<Understood, { tool: T }>;

interface Props<T extends Understood["tool"]> {
  turn: Turn;
  result: Result<T>;
  view: AppView;
  ask: (question: string, given?: Understood) => void;
}

function changeTurn(id: string, change: (turn: Turn) => void) {
  update((draft) => {
    const turn = draft.turns.find((item) => item.id === id);
    if (turn) change(turn);
  });
}

export function Answer({ turn, ask }: { turn: Turn; ask: Props<"unknown">["ask"] }) {
  const view = useApp();
  if (!view) return null;
  const { result } = turn;
  const shared = { turn, view, ask };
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
      return <GoalsAnswer {...shared} />;
    case "document":
      return <PaperAnswer {...shared} result={result} />;
    case "expense":
      return <ExpenseAnswer {...shared} result={result} />;
    case "clarify":
      return <ClarifyAnswer {...shared} result={result} />;
    default:
      return <UnknownAnswer {...shared} />;
  }
}

/** The decision first, then why. */
function Verdict({ view, title, children }: { view: AppView; title: string; children?: string }) {
  return (
    <div className="answer-head">
      <h2 className="verdict">{title}</h2>
      <div>
        {children && <p className="lead">{children}</p>}
        <Listen view={view} text={[title, children].filter(Boolean).join(" ")} />
      </div>
    </div>
  );
}

/**
 * Reads the answer aloud with a voice installed on this device, so nothing leaves it.
 * POST /api/agent/speak replaces this when the voice layer is ready.
 */
function Listen({ view: { t, language }, text }: { view: AppView; text: string }) {
  const [note, setNote] = useState("");
  const listen = () => {
    const voices = speechSynthesis.getVoices().filter((voice) => voice.localService);
    const voice =
      voices.find((item) => item.lang.replace("_", "-") === localeOf(language)) ??
      voices.find((item) => item.lang.startsWith(language));
    if (!voice) return setNote(t("noVoice"));
    setNote("");
    speechSynthesis.cancel();
    const speech = new SpeechSynthesisUtterance(text);
    speech.voice = voice;
    speech.lang = voice.lang;
    speechSynthesis.speak(speech);
  };
  return (
    <div className="row">
      <Button onClick={listen}>
        <Icon name="listen" /> {t("listen")}
      </Button>
      <span className="muted small" role="status">
        {note}
      </span>
    </div>
  );
}

function PurchaseAnswer({ turn, result, view }: Props<"purchase">) {
  const { t } = view;
  const { state } = turn;
  const { inputs } = result;
  const cards = useMemo(() => purchaseCards(state, inputs), [state, inputs]);
  const domain = useMemo(() => sharedDomain(state, cards), [state, cards]);
  const before = useMemo(() => forecastSaving(state), [state]);
  const chosen = cards.find((card) => card.kind === turn.pick) ?? cards[0];
  const [title, why] = purchaseVerdict(state, cards, view);
  return (
    <div className="answer-body">
      <Verdict view={view} title={title}>
        {why}
      </Verdict>
      <div className="options" role="group" aria-label={t("ways")}>
        {cards.map((card) => (
          <button
            key={card.kind}
            type="button"
            className="option"
            aria-pressed={card === chosen}
            onClick={() =>
              changeTurn(turn.id, (draft) => {
                draft.pick = card.kind;
              })
            }
          >
            <span>
              <b>{optionName(card, state, view)}</b>
              <b>{formatMoney(card.totalCost)}</b>
            </span>
            <span>
              <small>{optionDetail(card, inputs.price, view)}</small>
              <Safety safe={card.safe} t={t} />
            </span>
          </button>
        ))}
      </div>
      <MoneyStory key={chosen.kind} story={purchaseStory(state, chosen, view)} view={view} />
      <BalanceChart view={view} state={state} days={chosen.days} domain={domain} />
      <Section>
        <h3>{t("effect")}</h3>
        <GoalList view={view} state={state} saving={chosen.saving} before={before} wide />
      </Section>
      <PurchaseForm turn={turn} result={result} view={view} />
    </div>
  );
}

function PurchaseForm({
  turn,
  result: { inputs, wantsEmi },
  view: { t },
}: Pick<Props<"purchase">, "turn" | "result" | "view">) {
  const [error, setError] = useState<TextKey | null>(null);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const [price, months, perMonth, payToday, cheaper] = ["price", "months", "perMonth", "payToday", "cheaper"].map(
      (name) => readNumber(form.get(name)),
    );
    const hasEmi = !Number.isNaN(months) || !Number.isNaN(perMonth);
    if (!(price > 0)) return setError("errPrice");
    if (hasEmi && !(Number.isInteger(months) && months > 0 && months <= 120 && perMonth > 0)) return setError("errEmi");
    if (!Number.isNaN(cheaper) && !(cheaper > 0 && cheaper < price)) return setError("errCheaper");
    setError(null);
    const next: PurchaseRequest = {
      price,
      emi: hasEmi ? { months, perMonth, payToday: Math.max(0, payToday || 0) } : undefined,
      cheaperPrice: Number.isNaN(cheaper) ? undefined : cheaper,
    };
    changeTurn(turn.id, (draft) => {
      draft.result = { tool: "purchase", inputs: next, wantsEmi: false };
      draft.pick = undefined;
    });
  };
  const fields: [string, TextKey, number | undefined][] = [
    ["price", "price", inputs.price],
    ["months", "emiMonths", inputs.emi?.months],
    ["perMonth", "emiMonthly", inputs.emi?.perMonth],
    ["payToday", "emiToday", inputs.emi?.payToday || undefined],
    ["cheaper", "cheaperPrice", inputs.cheaperPrice],
  ];
  return (
    <details open={wantsEmi || undefined}>
      <summary>{t(wantsEmi ? "addEmi" : "changeNumbers")}</summary>
      <form onSubmit={submit} className="stack" noValidate>
        <div className="fields">
          {fields.map(([name, label, value]) => (
            <Field key={name} label={t(label)}>
              <input name={name} inputMode="numeric" defaultValue={value} />
            </Field>
          ))}
        </div>
        <p className="error" role="alert">
          {error && t(error)}
        </p>
        <div>
          <Button look="main" type="submit">
            {t("again")}
          </Button>
        </div>
      </form>
    </details>
  );
}

const breakTypes: [BreakType, TextKey, TextKey][] = [
  ["emergency", "emergency", "brWhy"],
  ["urgent", "urgent", "brWhyU"],
  ["treat", "treat", "brWhyT"],
];

function BreakAnswer({ turn, result, view }: Props<"break">) {
  const { t, date } = view;
  const { state } = turn;
  const { inputs } = result;
  const plan = useMemo(() => planBreak(state, { ...inputs, date: state.today }), [state, inputs]);
  const catchUp = useMemo(() => {
    const extra = plan.extraPerMonth;
    if (!extra) return extra;
    // Only suggest saving more if the balance can take it.
    const spare = plan.taken
      .filter((item) => item.from === "spare")
      .map(({ amount }) => ({ date: state.today, amount }));
    const saving = { ...plan.after.state, monthlySaving: state.monthlySaving + extra };
    return isSafe(state, forecast(saving, { payments: spare })) ? extra : null;
  }, [plan, state]);
  const covered = plan.uncovered <= 0;
  const setInputs = (change: Partial<typeof inputs>) =>
    changeTurn(turn.id, (draft) => {
      draft.result = { tool: "break", inputs: { ...inputs, ...change } };
      draft.outcome = undefined;
    });
  const name = (item: Taken) =>
    item.from === "spare" ? t("spare") : item.from === "reserve" ? t("reserve") : item.name;

  return (
    <div className="answer-body">
      <Verdict
        view={view}
        title={
          covered
            ? t("covered", { a: formatMoney(inputs.amount) })
            : t("notCovered", { a: formatMoney(plan.uncovered) })
        }
      >
        {t(breakTypes.find(([type]) => type === inputs.type)![2])}
      </Verdict>
      <div className="halves">
        <div>
          <p className="muted small">{t("whatKind")}</p>
          <div className="segments" role="group" aria-label={t("whatKind")}>
            {breakTypes.map(([type, label]) => (
              <button
                key={type}
                type="button"
                aria-pressed={type === inputs.type}
                onClick={() => setInputs({ type, allowGoals: undefined, allowReserve: undefined })}
              >
                {t(label)}
              </button>
            ))}
          </div>
        </div>
        <Section>
          <h3>{t("from")}</h3>
          <div className="split" aria-hidden="true">
            {plan.taken.map((item) => (
              <i key={item.goalId ?? item.from} data-from={item.from} style={{ flexGrow: item.amount }} />
            ))}
            {!covered && <i data-from="missing" style={{ flexGrow: plan.uncovered }} />}
          </div>
          <ul className="lines">
            {plan.taken.map((item) => (
              <li key={item.goalId ?? item.from}>
                <span className="keyed">
                  <i data-from={item.from} />
                  {name(item)}
                </span>
                <b>{formatMoney(item.amount)}</b>
              </li>
            ))}
            {!covered && (
              <li>
                <span className="keyed">
                  <i data-from="missing" />
                  {t("missing")}
                </span>
                <b>{formatMoney(plan.uncovered)}</b>
              </li>
            )}
          </ul>
          {plan.canAlsoUse && (
            <Button
              look="main"
              onClick={() => setInputs(plan.canAlsoUse === "reserve" ? { allowReserve: true } : { allowGoals: true })}
            >
              {t(plan.canAlsoUse === "reserve" ? "useReserve" : "useGoals")}
            </Button>
          )}
          {plan.gentler && (
            <p>
              {plan.gentler.fullAmountOn
                ? t("gentler", { a: formatMoney(plan.gentler.amountToday), d: date(plan.gentler.fullAmountOn) })
                : t("gentlerNever", { a: formatMoney(plan.gentler.amountToday) })}
            </p>
          )}
          {covered &&
            (turn.outcome === "applied" ? (
              <p className="note">{t("recorded")}</p>
            ) : (
              <div>
                <Button onClick={() => recordBreak(turn.id, inputs, view)}>{t("paidThis")}</Button>
              </div>
            ))}
        </Section>
      </div>
      <MoneyStory key={inputs.type} story={breakStory(state, plan, view)} view={view} />
      <BalanceChart view={view} state={state} days={plan.after.days} />
      <Section>
        <h3>{t("moves")}</h3>
        <GoalList view={view} state={plan.after.state} saving={plan.after.saving} before={plan.before.saving} wide />
        {catchUp !== 0 && <p>{catchUp ? t("catchUp", { a: formatMoney(catchUp) }) : t("noCatchUp")}</p>}
      </Section>
    </div>
  );
}

function recordBreak(turnId: string, inputs: Result<"break">["inputs"], { t }: AppView) {
  const now = moneyState(getApp());
  const plan = planBreak(now, { ...inputs, date: now.today });
  if (plan.uncovered > 0) return showToast(t("numbersChanged"));
  update((draft) => {
    for (const item of plan.taken) {
      if (item.from === "spare") draft.core.balance -= item.amount;
      if (item.from === "reserve") draft.core.reserve.saved -= item.amount;
      const goal = draft.core.goals.find(({ id }) => id === item.goalId);
      if (goal) goal.saved -= item.amount;
    }
    draft.paid.push({ date: now.today, amount: inputs.amount });
    draft.turns.find(({ id }) => id === turnId)!.outcome = "applied";
  }, t("recorded"));
}

function SavingsAnswer({ view }: Pick<Props<"savings">, "view">) {
  const { t, state } = view;
  const top = possibleCuts(state)
    .sort((a, b) => b.savedPerMonth - a.savedPerMonth)
    .at(0);
  return (
    <div className="stack">
      <Verdict view={view} title={top ? t("saveV", { n: top.name }) : t("noCuts")}>
        {top ? t("saveWhy", { a: formatMoney(top.savedPerMonth) }) : t("noCutsHelp")}
      </Verdict>
      <SavingPlanner view={view} />
    </div>
  );
}

/** "What about @Gym?" shows what the bill costs and what stopping it would do. */
function BillAnswer({ turn: { state }, result, view }: Props<"bill">) {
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
    </div>
  );
}

function ForecastAnswer({ turn: { state }, view }: Pick<Props<"forecast">, "turn" | "view">) {
  const { t, longDate } = view;
  const days = useMemo(() => forecast(state), [state]);
  const lowest = lowestPoint(nextYear(state, days));
  return (
    <div className="answer-body">
      <Verdict view={view} title={t(isSafe(state, days) ? "okV" : "okNo")}>
        {t("okWhy", {
          a: formatMoney(Math.floor(lowest.low)),
          d: longDate(lowest.date),
          m: formatMoney(state.minimumBalance),
        })}
      </Verdict>
      <MoneyStory story={yearStory(state, days, view)} view={view} />
      <BalanceChart view={view} state={state} days={days} />
      <Section>
        <h3>{t("free")}</h3>
        <BigAmount amount={spareMoney(state)} />
      </Section>
    </div>
  );
}

function GoalsAnswer({ turn: { state, mentions }, view }: Pick<Props<"goals">, "turn" | "view">) {
  const { t, date } = view;
  const saving = useMemo(() => forecastSaving(state), [state]);
  const reached = saving.goals.filter((goal) => goal.reachedOn !== null);
  const first =
    reached.find((goal) => mentions.includes(goal.id)) ??
    reached.sort((a, b) => a.reachedOn!.localeCompare(b.reachedOn!)).at(0);
  return (
    <div className="answer-body">
      <Verdict view={view} title={first ? t("goalV", { n: first.name, d: date(first.reachedOn) }) : t("noGoalDate")}>
        {first
          ? t("goalWhy", { a: formatMoney(state.monthlySaving), d: date(saving.reserveFullOn) })
          : t("noGoalDateHelp")}
      </Verdict>
      <Section>
        <h3>{t("goals")}</h3>
        <GoalList view={view} state={state} saving={saving} wide />
      </Section>
    </div>
  );
}

const fieldNames = { net: "fieldNet", paidOn: "fieldPaidOn", basic: "fieldBasic", hra: "fieldHra" } as const;

function PaperAnswer({ result, view }: Props<"document">) {
  const { t, app } = view;
  const ready = app.papers.find((paper) => paper.status === "ready");
  if (!ready) {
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
      title={t("docV", {
        f: t(fieldNames[result.field]).toLowerCase(),
        a: formatMoney(Number(ready.fields[result.field])),
      })}
    >
      {t(ready.sample ? "docWhy" : "docTyped", { t: ready.title, p: 1 })}
    </Verdict>
  );
}

function ExpenseAnswer({ turn, result: { draft }, view }: Props<"expense">) {
  const { t, state } = view;
  const [category, setCategory] = useState(draft.category);
  const [error, setError] = useState<TextKey | null>(null);
  if (turn.outcome === "dismissed") return <p className="why">{t("notSaved")}</p>;
  if (turn.outcome === "applied")
    return (
      <div className="stack">
        <Verdict view={view} title={t("expenseAdded", { a: formatMoney(draft.amount) })}>
          {t("expenseAddedWhy")}
        </Verdict>
        <div>
          <Link className="button button-plain" href="/today">
            {t("seeToday")}
          </Link>
        </div>
      </div>
    );
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const amount = readNumber(form.get("amount"));
    const date = String(form.get("date"));
    if (!(amount > 0)) return setError("errAmount");
    if (!date || date > state.today) return setError("errPast");
    update((next) => {
      next.entries.push({ id: newId(), direction: "out", amount, category, date });
      next.core.balance -= amount;
      const own = next.turns.find(({ id }) => id === turn.id)!;
      own.result = { tool: "expense", draft: { amount, category, date } };
      own.outcome = "applied";
    }, t("expenseSaved"));
  };
  const options = [
    ...sampleCategories.map(({ id, name }) => ({ value: id, label: name })),
    { value: "other", label: t("other") },
  ];
  return (
    <div className="stack narrow-form">
      <div>
        <h2 className="verdict">{t("addQ")}</h2>
        <p className="why">{t("addWhy")}</p>
      </div>
      <form onSubmit={submit} className="stack" noValidate>
        <div className="fields">
          <Field label={t("amount")}>
            <input name="amount" inputMode="numeric" defaultValue={draft.amount || ""} />
          </Field>
          <div className="field">
            <span>{t("whatFor")}</span>
            <Select ariaLabel={t("whatFor")} options={options} value={category} onChange={setCategory} />
          </div>
          <Field label={t("when")}>
            <input name="date" type="date" max={state.today} defaultValue={draft.date} />
          </Field>
        </div>
        <p className="error" role="alert">
          {error && t(error)}
        </p>
        <div className="row">
          <Button look="main" type="submit">
            {t("add")}
          </Button>
          <Button
            onClick={() =>
              changeTurn(turn.id, (own) => {
                own.outcome = "dismissed";
              })
            }
          >
            {t("cancel")}
          </Button>
        </div>
      </form>
    </div>
  );
}

function ClarifyAnswer({ result: { about, choices }, view, ask }: Props<"clarify">) {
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
      <h2 className="verdict">{t(question[about.missing])}</h2>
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

function UnknownAnswer({ view, ask }: Pick<Props<"unknown">, "view" | "ask">) {
  return (
    <div className="stack">
      <Verdict view={view} title={view.t("cantHelp")}>
        {view.t("cantHelpWhy")}
      </Verdict>
      <Examples view={view} ask={ask} />
    </div>
  );
}

export function Examples({ view: { language }, ask }: Pick<Props<"unknown">, "view" | "ask">) {
  const own = sampleQuestions[language];
  const questions = own.length > 1 ? own : [...own, ...sampleQuestions.en.slice(1)];
  return (
    <ul className="examples">
      {questions.map((question) => (
        <li key={question}>
          <button type="button" onClick={() => ask(question)}>
            {question}
          </button>
        </li>
      ))}
    </ul>
  );
}
