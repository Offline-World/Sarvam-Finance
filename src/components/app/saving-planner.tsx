"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { formatMoney, type TextKey } from "@/i18n";
import { forecastSaving, type SavingForecast } from "@/lib/money/goals";
import { daysLater } from "@/lib/money/savings";
import { perMonth, periods, readIdea, type IdeaDraft, type Period } from "../ask/idea";
import { GoalList } from "./goal-list";
import { goalsSooner, savingChoices, spendingItems } from "./plan";
import { newId, update } from "./store";
import { BigAmount, Button, Field, readNumber, Section, Select, Switch } from "./ui";
import type { AppView } from "./use-app";

const periodNames: Record<Period, TextKey> = {
  day: "everyDay",
  week: "everyWeek",
  month: "everyMonth",
  year: "everyYear",
};

/** Recommended cuts and the person's own ideas, with what they do to every goal. */
export function SavingPlanner({ view, withIdeas = false }: { view: AppView; withIdeas?: boolean }) {
  const { app, state, t } = view;
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const { recommended, ideas, kept, total } = useMemo(() => savingChoices(app, state, chosen), [app, state, chosen]);
  const before = useMemo(() => forecastSaving(state), [state]);
  const after = useMemo(
    () => forecastSaving(state, { monthlySaving: Math.floor(state.monthlySaving + total) }),
    [state, total],
  );
  /** What "Add to my plan" last added, and when the goals would have arrived without it. */
  const [added, setAdded] = useState<{ ids: string[]; total: number; before: SavingForecast } | null>(null);
  // It stays until something else is switched on, or what was added is undone or taken out.
  const result = chosen.size === 0 && added?.ids.every((id) => app.kept.some((cut) => cut.id === id)) ? added : null;
  const extra = result?.total ?? total;
  const sooner = result && goalsSooner(result.before, before);
  // On its own page each part is a panel. Inside an answer, the chat window already is one.
  const part = withIdeas ? "panel is-padded" : undefined;
  const choose = (id: string, on: boolean) =>
    setChosen((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const addToPlan = () => {
    update((draft) => {
      draft.kept.push(...kept);
      draft.ideas = draft.ideas.filter((idea) => !kept.some((cut) => cut.id === idea.id));
    }, t("addedToPlan"));
    setAdded({ ids: kept.map((cut) => cut.id), total, before });
    setChosen(new Set());
  };

  return (
    <div className="planner-room">
      <div className="planner">
        <div className="stack">
          {/* On a small screen the total is far below the switches, so it follows along here. */}
          <p className="planner-total" aria-hidden="true">
            <span>{t("extra")}</span>
            <b>{formatMoney(extra)}</b>
          </p>
          <section className={part}>
            <h2 className="section-title">{t("recommended")}</h2>
            {recommended.length === 0 && (
              <p className="note">
                {t(app.kept.length > 0 ? "noCutsHelp" : "noFlexHelp")}{" "}
                {app.kept.length === 0 && <Link href="/plan">{t("plan")}</Link>}
              </p>
            )}
            <ul className="choices">
              {recommended.map((cut) => {
                const habit = state.habits.find((item) => item.id === cut.id);
                const detail = habit
                  ? t("aDayDownTo", { a: formatMoney(habit.perDay), b: formatMoney(habit.minPerDay ?? 0) })
                  : t(cut.kind === "stop" ? "everyMonth" : "downToLowest");
                return (
                  <Choice
                    key={cut.id}
                    title={t(cut.kind === "stop" ? "stopIt" : "spendLess", { x: cut.name.toLowerCase() })}
                    detail={detail}
                    amount={cut.savedPerMonth}
                    aMonth={t("aMonth")}
                    on={chosen.has(cut.id)}
                    onChange={(on) => choose(cut.id, on)}
                  />
                );
              })}
            </ul>
          </section>

          {ideas.length > 0 && (
            <section className={part}>
              <h2 className="section-title">{t("yourIdeas")}</h2>
              <ul className="choices">
                {ideas.map((idea) => {
                  const item = idea.item.name.toLowerCase();
                  const detail =
                    idea.saves < 1
                      ? t("alreadyCovered")
                      : t(idea.saves < idea.asked - 0.5 ? "onlyLeft" : "comesFrom", { x: item });
                  return (
                    <Choice
                      key={idea.id}
                      title={idea.name}
                      detail={detail}
                      amount={idea.saves}
                      aMonth={t("aMonth")}
                      on={idea.on}
                      onChange={(on) => choose(idea.id, on)}
                      onRemove={{
                        label: t("remove"),
                        run: () =>
                          update((draft) => {
                            draft.ideas = draft.ideas.filter(({ id }) => id !== idea.id);
                          }, t("ideaRemoved")),
                      }}
                    />
                  );
                })}
              </ul>
            </section>
          )}

          {withIdeas && <OwnIdea view={view} onAdd={(id) => choose(id, true)} />}

          {app.kept.length > 0 && (
            <section className={part}>
              <h2 className="section-title">{t("inYourPlan")}</h2>
              <ul className="lines">
                {app.kept.map((cut) => (
                  <li key={cut.id}>
                    <span>
                      {cut.name}
                      <small>{t(cut.kind === "idea" ? "yourIdea" : cut.kind === "stop" ? "stopped" : "reduced")}</small>
                    </span>
                    <b>{formatMoney(cut.savedPerMonth)}</b>
                    <Button
                      aria-label={`${t("takeOut")}: ${cut.name}`}
                      onClick={() =>
                        update((draft) => {
                          draft.kept = draft.kept.filter(({ id }) => id !== cut.id);
                        }, t("takenOut"))
                      }
                    >
                      {t("takeOut")}
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside>
          <h2>{t("extra")}</h2>
          <p aria-live="polite">
            <BigAmount amount={extra} />
          </p>
          {result && (
            <p className="planner-added" role="status">
              {!sooner
                ? t("addedSaving", { a: formatMoney(result.total) })
                : sooner[0] === sooner[1]
                  ? t("addedSooner", { a: formatMoney(result.total), n: sooner[0] })
                  : t("addedSoonerRange", { a: formatMoney(result.total), n: sooner[0], m: sooner[1] })}
            </p>
          )}
          <h3>{t("goals")}</h3>
          <GoalList view={view} state={state} saving={after} before={result?.before ?? before} />
          {recommended.length + ideas.length > 0 && (
            <Button look="main" disabled={kept.length === 0} onClick={addToPlan}>
              {t(kept.length > 0 ? "addToPlan" : "switchOne")}
            </Button>
          )}
        </aside>
      </div>
    </div>
  );
}

function Choice({
  title,
  detail,
  amount,
  aMonth,
  on,
  onChange,
  onRemove,
}: {
  title: string;
  detail: string;
  amount: number;
  aMonth: string;
  on: boolean;
  onChange: (on: boolean) => void;
  onRemove?: { label: string; run: () => void };
}) {
  return (
    <li className="choice" data-on={on || undefined}>
      <Switch checked={on} onChange={onChange} disabled={amount < 1} ariaLabel={title} />
      <span>
        <b>{title}</b>
        <small>{detail}</small>
        {onRemove && (
          <Button look="link" onClick={onRemove.run} aria-label={`${onRemove.label}: ${title}`}>
            {onRemove.label}
          </Button>
        )}
      </span>
      <span className="choice-amount">
        <b>{formatMoney(amount)}</b>
        <small>{aMonth}</small>
      </span>
    </li>
  );
}

function OwnIdea({ view: { state, t }, onAdd }: { view: AppView; onAdd: (id: string) => void }) {
  const [draft, setDraft] = useState<IdeaDraft | null>(null);
  const items = useMemo(() => spendingItems(state), [state]);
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
    return sooner.length > 0
      ? sooner.map(({ name, days }) => `${name}: ${t("sooner", { n: days! })}`).join(". ")
      : t("ideaSmall");
  };
  const add = (event: FormEvent) => {
    event.preventDefault();
    if (!draft || !ready) return;
    const id = newId();
    update((next) => {
      next.ideas.push({ id, name: draft.name, itemId: item.id, perMonth: saves });
    }, t("ideaAdded"));
    onAdd(id);
    setDraft(null);
  };

  return (
    <Section className="own-idea panel is-padded">
      <h2>{t("ideaTitle")}</h2>
      <p className="muted">{t("ideaHelp")}</p>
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
        <ul className="examples">
          {(["ideaCab", "ideaCook", "ideaPhone"] as const).map((key) => (
            <li key={key}>
              <button type="button" onClick={() => start(t(key))}>
                {t(key)}
              </button>
            </li>
          ))}
        </ul>
      )}
      {draft && (
        <form className="stack" onSubmit={add} noValidate>
          <div className="fields">
            <Field label={t("youSave")}>
              <input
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
                {t("addIdea")}
              </Button>
            )}
            <Button onClick={() => setDraft(null)}>{t("cancel")}</Button>
          </div>
        </form>
      )}
    </Section>
  );
}
