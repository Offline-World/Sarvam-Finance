import { useMemo } from "react";
import { formatMoney, type TextKey } from "@/i18n";
import { planBreak, type BreakPlan, type BreakType, type Taken } from "@/lib/money/breaks";
import { BalanceChart } from "../app/balance-chart";
import { GoalList } from "../app/goal-list";
import { moneyState } from "../app/plan";
import { getApp, showToast, update } from "../app/store";
import { Button, Section } from "../app/ui";
import type { AppView } from "../app/use-app";
import { changeTurn, Views, Workings, type AnswerProps } from "./answer-parts";
import { MoneyStory } from "./money-story";
import { Outcome } from "./outcome";
import { Verdict } from "./replies";
import { breakStory } from "./story";

const breakTypes: [BreakType, TextKey, TextKey][] = [
  ["emergency", "emergency", "brWhy"],
  ["urgent", "urgent", "brWhyU"],
  ["treat", "treat", "brWhyT"],
];

export function BreakAnswer({ turn, result, view }: AnswerProps<"break">) {
  const { t, date } = view;
  const { state } = turn;
  const { inputs } = result;
  const plan = useMemo(() => planBreak(state, { ...inputs, date: state.today }), [state, inputs]);
  const covered = plan.uncovered <= 0;
  const safe = covered && plan.after.safe;
  /** Once it's paid the card is a record, so it can't be changed and paid again. */
  const paid = turn.outcome === "applied";
  const setInputs = (change: Partial<typeof inputs>) =>
    changeTurn(turn.id, (draft) => {
      if (draft.outcome === "applied") return;
      draft.state = view.state;
      draft.result = { tool: "break", inputs: { ...inputs, ...change } };
      draft.reply = undefined;
    });
  const name = (item: Taken) =>
    item.from === "spare" ? t("spare") : item.from === "reserve" ? t("reserve") : item.name;

  const title = covered
    ? t("covered", { a: formatMoney(inputs.amount) })
    : t("notCovered", { a: formatMoney(plan.uncovered) });

  return (
    <div className="answer-body">
      <Verdict view={view} turn={turn} title={title} safe={safe}>
        {t(breakTypes.find(([type]) => type === inputs.type)![2])}
      </Verdict>
      {covered && (
        <div className="outcomes">
          <Outcome view={view} safe={safe} title={t("tightestAfter")} lowest={plan.lowest} state={state} />
        </div>
      )}
      <div>
        <p className="muted small">{t("whatKind")}</p>
        <div className="segments" role="group" aria-label={t("whatKind")}>
          {breakTypes.map(([type, label]) => (
            <button
              key={type}
              type="button"
              aria-pressed={type === inputs.type}
              disabled={paid}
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
        {!paid && plan.canAlsoUse && (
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
          (paid ? (
            <p className="note">{t("recorded")}</p>
          ) : (
            <div>
              <Button onClick={() => recordBreak(turn.id, inputs, plan, view)}>{t("paidThis")}</Button>
            </div>
          ))}
      </Section>
      <Workings turn={turn} view={view}>
        <Views
          label={title}
          views={[
            {
              key: "why",
              name: t("viewWhy"),
              body: <MoneyStory key={inputs.type} story={breakStory(state, plan, view)} view={view} />,
            },
            {
              key: "balance",
              name: t("viewBalance"),
              body: <BalanceChart view={view} state={state} days={plan.after.days} />,
            },
            {
              key: "goals",
              name: t("goalsTitle"),
              body: (
                <div className="stack">
                  <GoalList
                    view={view}
                    state={plan.after.state}
                    saving={plan.after.saving}
                    before={plan.before.saving}
                    wide
                  />
                  <CatchUp plan={plan} t={t} />
                </div>
              ),
            },
          ]}
        />
      </Workings>
    </div>
  );
}

/** What saving more each month can and can't bring back. */
function CatchUp({ plan: { extraPerMonth, extraToRestoreDates }, t }: { plan: BreakPlan; t: AppView["t"] }) {
  if (extraToRestoreDates === 0) return null;
  if (!extraPerMonth) return <p>{t("noCatchUp")}</p>;
  return (
    <p>{t(extraPerMonth === extraToRestoreDates ? "catchUp" : "catchUpPart", { a: formatMoney(extraPerMonth) })}</p>
  );
}

function recordBreak(
  turnId: string,
  inputs: AnswerProps<"break">["result"]["inputs"],
  shown: BreakPlan,
  { t }: AppView,
) {
  const app = getApp();
  if (app.turns.find(({ id }) => id === turnId)?.outcome === "applied") return;
  const now = moneyState(app);
  const plan = planBreak(now, { ...inputs, date: now.today });
  // Only what the card shows is ever taken.
  if (plan.uncovered > 0 || JSON.stringify(plan.taken) !== JSON.stringify(shown.taken))
    return showToast(t("numbersChanged"));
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
