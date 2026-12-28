"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { formatMoney, type TextKey } from "@/i18n";
import { forecastSaving } from "@/lib/money/goals";
import { daysLater, possibleCuts } from "@/lib/money/savings";
import type { MoneyState } from "@/lib/money/types";
import { perMonth, periods, readIdea, type IdeaDraft, type Period } from "../ask/idea";
import { CoinFlag } from "./coin-flag";
import { goalsGetDates, goalsSooner, savingChoices, spendingItems, withoutSavings } from "./plan";
import { withSampleNames } from "./sample-names";
import { newId, update, type KeptCut } from "./store";
import { Button, Field, Icon, readNumber, Section, Select } from "./ui";
import type { AppView } from "./use-app";
import "./saving-planner.css";

const periodNames: Record<Period, TextKey> = {
  day: "everyDay",
  week: "everyWeek",
  month: "everyMonth",
  year: "everyYear",
};

interface Row {
  id: string;
  title: string;
  detail: string;
  amount: number;
  added: boolean;
  /** Only an idea of the person's own can be thrown away. */
  isIdea?: boolean;
}

/** What the person could cut, the longest bar first, and what the cuts in their plan do to every goal. */
export function SavingPlanner({ view, withIdeas = false }: { view: AppView; withIdeas?: boolean }) {
  const { app, state, language, t } = view;
  const list = useRef<HTMLUListElement>(null);
  const base = useMemo(() => {
    const plan = withoutSavings(app);
    return app.mode === "sample" ? withSampleNames(plan, language) : plan;
  }, [app, language]);
  const { recommended, ideas } = useMemo(() => savingChoices(app, state, new Set()), [app, state]);
  const result = useResult(view, base);
  /** Whether the person has marked anything as something they could cut. */
  const marked = useMemo(() => possibleCuts(base).length > 0, [base]);
  const canSpendLess = useMemo(() => spendingItems(state).length > 0, [state]);

  const wordsFor = (cut: Pick<KeptCut, "name" | "kind">, itemId: string, from: MoneyState): Pick<Row, "title" | "detail"> => {
    if (cut.kind === "idea") {
      const item = spendingItems(from).find(({ id }) => id === itemId);
      return { title: cut.name, detail: item ? t("comesFrom", { x: item.name.toLowerCase() }) : t("yourIdea") };
    }
    const habit = from.habits.find(({ id }) => id === itemId);
    const lower = habit?.minPerDay !== undefined;
    return {
      title: t(cut.kind === "stop" ? "stopIt" : "spendLess", { x: cut.name.toLowerCase() }),
      detail: lower
        ? t("aDayDownTo", { a: formatMoney(habit.perDay), b: formatMoney(habit.minPerDay!) })
        : t(cut.kind === "stop" ? "everyMonth" : "downToLowest"),
    };
  };
  const rows: Row[] = [
    ...app.kept.map((cut) => ({ id: cut.id, amount: cut.savedPerMonth, added: true, ...wordsFor(cut, cut.itemId, base) })),
    ...recommended.map((cut) => ({ id: cut.id, amount: cut.savedPerMonth, added: false, ...wordsFor(cut, cut.id, state) })),
    ...ideas.map(({ id, name, item, saves, asked }) => {
      const detail = saves < 1 ? "alreadyCovered" : saves < asked - 0.5 ? "onlyLeft" : "comesFrom";
      return { id, amount: saves, added: false, isIdea: true, title: name, detail: t(detail, { x: item.name.toLowerCase() }) };
    }),
  ].sort((a, b) => b.amount - a.amount);
  const longest = Math.max(1, ...rows.map(({ amount }) => amount));

  const addCuts = (cuts: KeptCut[]) =>
    update((draft) => {
      draft.kept.push(...cuts);
      draft.ideas = draft.ideas.filter(({ id }) => !cuts.some((cut) => cut.id === id));
    }, t("addedToPlan"));
  const takeOut = (id: string) =>
    update((draft) => {
      const cut = draft.kept.find((item) => item.id === id);
      draft.kept = draft.kept.filter((item) => item !== cut);
      // Something they thought of themselves goes back on the list. The rest comes back by itself.
      if (cut?.kind === "idea") draft.ideas.push({ id, name: cut.name, itemId: cut.itemId, perMonth: cut.savedPerMonth });
    }, t("takenOut"));
  const addIdea = (cut: KeptCut) => {
    flushSync(() => addCuts([cut]));
    // Its form has closed, so the keyboard goes on from its new line.
    list.current?.querySelector<HTMLElement>(`[data-cut="${cut.id}"] .cut-press`)?.focus();
  };

  return (
    <div className="planner-room">
      <div className="planner">
        <div className="planner-list">
          {result.total >= 1 && (
            <p className="planner-total" data-safe={result.helps || undefined} aria-hidden="true">
              {!result.added && <span>{t("saveCould")}</span>}
              <b>
                {formatMoney(result.total)} {t("aMonth")}
              </b>
              {result.added && <span>{result.said ?? t("addedToPlan")}</span>}
            </p>
          )}
          {rows.length > 0 && (
            <ul ref={list} className="cuts" aria-label={t("saveCuts")}>
              {rows.map((row, i) => (
                <Cut
                  // The same line before and after it is added, so what was pressed keeps the focus.
                  key={rows.findIndex(({ id }) => id === row.id) === i ? row.id : `${row.id}-again`}
                  t={t}
                  row={row}
                  share={row.amount / longest}
                  onPress={() => (row.added ? takeOut(row.id) : addCuts(savingChoices(app, state, new Set([row.id])).kept))}
                  onRemove={() =>
                    update((draft) => {
                      draft.ideas = draft.ideas.filter(({ id }) => id !== row.id);
                    }, t("ideaRemoved"))
                  }
                />
              ))}
            </ul>
          )}
          {marked && recommended.length === 0 && <p className="note">{t("noCutsHelp")}</p>}
          {withIdeas && canSpendLess && <OwnIdea view={view} showSpending={!marked} onAdd={addIdea} />}
          {!marked && (
            <p className="note">
              {t("noFlexHelp")} <Link href="/plan">{t("plan")}</Link>
            </p>
          )}
        </div>
        <Result view={view} result={result} />
      </div>
    </div>
  );
}

function Cut({ t, row, share, onPress, onRemove }: { t: AppView["t"]; row: Row; share: number; onPress: () => void; onRemove: () => void }) {
  const { title, detail, amount, added } = row;
  return (
    <li className="cut" data-cut={row.id} data-added={added || undefined}>
      <div className="cut-name">
        <b>{title}</b>
        <small>{detail}</small>
        {row.isIdea && (
          <Button look="link" onClick={onRemove} aria-label={`${t("remove")}: ${title}`}>
            {t("remove")}
          </Button>
        )}
      </div>
      <CutBar t={t} amount={amount} share={share} />
      <div className="cut-act">
        {added && (
          <span className="safety is-safe">
            <Icon name="safe" size={18} /> {t("addedToPlan")}
          </span>
        )}
        <Button
          look={added ? "link" : "plain"}
          className="cut-press"
          disabled={!added && amount < 1}
          aria-label={`${t(added ? "undo" : "add")}: ${title}`}
          onClick={onPress}
        >
          {!added && <Icon name="add" />}
          {t(added ? "undo" : "add")}
        </Button>
      </div>
    </li>
  );
}

type SavingResult = ReturnType<typeof useResult>;

function CutBar({ t, amount, share }: { t: AppView["t"]; amount: number; share: number }) {
  return (
    <p className="cut-bar">
      <span style={{ width: `${share * 100}%` }}>
        <b>{formatMoney(amount)}</b> <span className="visually-hidden">{t("aMonth")}</span>
      </span>
    </p>
  );
}

/** What the savings in the plan do. Before there are any, what everything on the list could do. */
function useResult({ app, state, t }: AppView, base: MoneyState) {
  const added = app.kept.length > 0;
  const total = useMemo(() => {
    if (app.kept.length > 0) return app.kept.reduce((sum, cut) => sum + cut.savedPerMonth, 0);
    const { recommended, ideas } = savingChoices(app, state, new Set());
    return savingChoices(app, state, new Set([...recommended, ...ideas].map(({ id }) => id))).total;
  }, [app, state]);
  const now = useMemo(() => forecastSaving(state), [state]);
  const before = useMemo(() => forecastSaving(base), [base]);
  const after = useMemo(
    () => (added ? now : forecastSaving(state, { monthlySaving: Math.floor(state.monthlySaving + total) })),
    [added, now, state, total],
  );
  const sooner = goalsSooner(before, after);
  const getDates = goalsGetDates(before, after);
  const goals = [
    // A reserve with no target isn't something to wait for.
    ...(state.reserve.target > 0 ? [{ id: "reserve", name: t("reserve"), on: now.reserveFullOn, was: before.reserveFullOn, wantedBy: null }] : []),
    ...state.goals.map(({ id, name, wantedBy }, i) => ({
      id,
      name,
      wantedBy,
      on: now.goals[i].reachedOn,
      was: before.goals.find((goal) => goal.id === id)?.reachedOn ?? null,
    })),
  ];
  const says = () => {
    if (goals.length === 0 || total < 1) return null;
    if (sooner) {
      const [n, m] = sooner;
      if (n === m) return t(added ? "saveSooner" : "saveAllSooner", { n });
      return t(added ? "saveSoonerRange" : "saveAllSoonerRange", { n, m });
    }
    if (getDates) return t(added ? "saveDates" : "saveAllDates");
    return added ? t("saveNoMove") : null;
  };
  return { added, total, goals, said: says(), helps: added && (sooner !== null || getDates) };
}

function Result({ view: { t, date }, result: { added, total, goals, said, helps } }: { view: AppView; result: SavingResult }) {
  return (
    <section className="planner-result">
      <div aria-live="polite">
        {total >= 1 && (
          <div className="planner-sum">
            <h2>
              <span className={added ? "is-safe" : undefined}>{t(added ? "addedToPlan" : "saveCould")}</span>{" "}
              <span className="planner-amount">
                {formatMoney(total)} <small>{t("aMonth")}</small>
              </span>
            </h2>
            {helps && <CoinFlag safe size={150} />}
          </div>
        )}
        {said && (
          <p className="planner-says" data-safe={helps || undefined}>
            {said}
          </p>
        )}
      </div>
      <div className="planner-goals">
        <h3>{t("goals")}</h3>
        {goals.length === 0 ? (
          <p>
            {t("noGoals")} <Link href="/plan">{t("addGoal")}</Link>
          </p>
        ) : (
          <ul>
            {goals.map(({ id, name, on, was, wantedBy }) => {
              const days = daysLater(on, was);
              return (
                <li key={id}>
                  <b>{name}</b>
                  <span>
                    <b>{date(on)}</b>
                    {days !== null && days > 0 && <small className="is-sooner">{t("sooner", { n: days })}</small>}
                    {wantedBy && (on === null || on > wantedBy) && (
                      <small className="is-late">
                        <Icon name="unsafe" size={15} /> {t("lateFor", { d: date(wantedBy) })}
                      </small>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <Link className="button button-main" href="/plan">
        {t("saveSeePlan")}
        <Icon name="next" size={22} />
      </Link>
    </section>
  );
}

function OwnIdea({ view: { state, t }, showSpending, onAdd }: {
  view: AppView;
  /** Nothing is marked as something to cut, so the person starts from what they spend. */
  showSpending: boolean;
  onAdd: (cut: KeptCut) => void;
}) {
  const [draft, setDraft] = useState<IdeaDraft | null>(null);
  const items = useMemo(() => spendingItems(state).sort((a, b) => b.perMonth - a.perMonth), [state]);
  const before = useMemo(() => forecastSaving(state), [state]);
  const start = (text: string) => {
    if (text.trim()) setDraft(readIdea(text.trim(), items));
  };

  const item = items.find(({ id }) => id === draft?.itemId);
  const saves = draft ? perMonth(readNumber(draft.amount), draft.period) : 0;
  const tooMuch = item !== undefined && saves > item.perMonth + 0.5;
  const ready = item !== undefined && saves > 0 && !tooMuch;

  const effect = () => {
    const after = forecastSaving(state, { monthlySaving: Math.floor(state.monthlySaving + saves) });
    const sooner = [
      { name: t("reserve"), days: daysLater(after.reserveFullOn, before.reserveFullOn) },
      ...before.goals.map((goal, i) => ({
        name: goal.name,
        days: daysLater(after.goals[i].reachedOn, goal.reachedOn),
      })),
    ].filter(({ days }) => days !== null && days > 0);
    if (sooner.length > 0) return sooner.map(({ name, days }) => `${name}: ${t("sooner", { n: days! })}`).join(". ");
    if (state.reserve.target <= 0 && state.goals.length === 0) return "";
    return goalsGetDates(before, after) ? t("saveAllDates") : t("ideaSmall");
  };
  const add = (event: FormEvent) => {
    event.preventDefault();
    if (!draft || !ready) return;
    setDraft(null);
    onAdd({ id: newId(), itemId: item.id, name: draft.name, kind: "idea", savedPerMonth: Math.min(saves, item.perMonth) });
  };

  return (
    <Section className="own-idea">
      {showSpending && (
        <ul className="cuts" aria-label={t("saveSpending")}>
          {items.map(({ id, name, perMonth: spent }) => (
            <li key={id} className="cut">
              <div className="cut-name">
                <b>{name}</b>
              </div>
              <CutBar t={t} amount={spent} share={spent / items[0].perMonth} />
              <div className="cut-act">
                <Button
                  className="cut-press"
                  aria-label={`${t("saveCutThis")}: ${name}`}
                  onClick={() => {
                    const text = t("spendLess", { x: name.toLowerCase() });
                    setDraft({ text, name: text, amount: "", period: "month", itemId: id });
                  }}
                >
                  {t("saveCutThis")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <h2>{t("ideaTitle")}</h2>
      <form
        className="idea-ask"
        onSubmit={(event) => {
          event.preventDefault();
          start(String(new FormData(event.currentTarget).get("idea")));
        }}
      >
        <input
          key={draft?.text}
          name="idea"
          maxLength={90}
          autoComplete="off"
          aria-label={t("ideaTitle")}
          placeholder={t("ideaPlaceholder")}
          defaultValue={draft?.text}
        />
        <Button look="main" type="submit">
          {t("workOut")}
        </Button>
      </form>
      {!draft && (
        <ul className="idea-examples">
          {(["ideaCab", "ideaCook", "ideaPhone"] as const).map((key) => (
            <li key={key}>
              <Button onClick={() => start(t(key))}>{t(key)}</Button>
            </li>
          ))}
        </ul>
      )}
      {draft && (
        <form key={draft.text} className="stack" onSubmit={add} noValidate>
          <div className="fields">
            <Field label={t("youSave")}>
              <input
                // Everything else is filled in already.
                autoFocus={draft.amount === "" && draft.itemId !== ""}
                inputMode="numeric"
                value={draft.amount}
                onChange={(event) => setDraft({ ...draft, amount: event.target.value })}
              />
            </Field>
            <div className="field">
              <span>{t("howOften")}</span>
              <Select
                ariaLabel={t("howOften")}
                value={draft.period}
                options={periods.map((value) => ({ value, label: t(periodNames[value]) }))}
                onChange={(value) => setDraft({ ...draft, period: value as Period })}
              />
            </div>
            <div className="field">
              <span>{t("comesOutOf")}</span>
              <Select
                ariaLabel={t("comesOutOf")}
                value={draft.itemId}
                placeholder={t("chooseOne")}
                menuWidth={240}
                options={items.map(({ id, name }) => ({ value: id, label: name }))}
                onChange={(value) => setDraft({ ...draft, itemId: value })}
              />
            </div>
          </div>
          <p role="status" className={tooMuch ? "error" : ready ? "result" : ""}>
            {!item ? (
              t("whichSpending")
            ) : tooMuch ? (
              t("ideaTooMuch", { a: formatMoney(item.perMonth), x: item.name.toLowerCase(), b: formatMoney(saves) })
            ) : !ready ? (
              t("howMuchSave", { a: formatMoney(item.perMonth), x: item.name.toLowerCase() })
            ) : (
              <>
                <b>{t("ideaSaves", { a: formatMoney(saves) })}</b> {effect()}
              </>
            )}
          </p>
          <div className="row">
            {ready && (
              <Button look="main" type="submit">
                {t("addToPlan")}
              </Button>
            )}
            <Button onClick={() => setDraft(null)}>{t("cancel")}</Button>
          </div>
        </form>
      )}
    </Section>
  );
}
