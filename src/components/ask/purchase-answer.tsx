import { useMemo, useState, type FormEvent } from "react";
import { formatMoney, type TextKey } from "@/i18n";
import { forecastSaving } from "@/lib/money/goals";
import { coversPrice, outlastsPay, type OptionKind, type PurchaseRequest } from "@/lib/money/purchase";
import { BalanceChart } from "../app/balance-chart";
import { GoalList } from "../app/goal-list";
import { Button, Field, readNumber, Safety, unreadable } from "../app/ui";
import { changeTurn, Part, Views, Workings, type AnswerProps } from "./answer-parts";
import { DailyBalance } from "./daily-balance";
import { MoneyStory } from "./money-story";
import { effectOnGoals, ifTitle, optionDetail, optionName, optionReason, purchaseCards, purchaseVerdict, sharedDomain } from "./options";
import { Outcome } from "./outcome";
import { cardTitle, Verdict } from "./replies";
import { purchaseStory } from "./story";

const paidInFull: OptionKind[] = ["wait", "saveUp", "onDate"];

export function PurchaseAnswer({ turn, result, view }: AnswerProps<"purchase">) {
  const { t } = view;
  const { state } = turn;
  const { inputs } = result;
  const cards = useMemo(() => purchaseCards(state, inputs), [state, inputs]);
  const domain = useMemo(() => sharedDomain(state, cards), [state, cards]);
  const before = useMemo(() => forecastSaving(state), [state]);
  // A day picked on the front page opens on that day, whichever option pays then.
  const theirs = cards.find((card) => paidInFull.includes(card.kind) && card.payments[0].date === inputs.payOn);
  const chosen = cards.find((card) => card.kind === turn.pick) ?? theirs ?? cards[0];
  // The server's sentence was written for the recommended way, so it goes when another is picked.
  const other = chosen !== cards[0];
  const [title, why] = other ? [cardTitle(chosen, view), optionReason(chosen, view)] : purchaseVerdict(state, cards, view);
  const payNow = cards.find((card) => card.kind === "payNow");
  // What happens if it is paid today is only news when that isn't safe. With no safe way at all, it says enough by itself.
  const danger = payNow && !payNow.safe && payNow !== chosen ? payNow : undefined;
  const shown = danger && !turn.pick && !chosen.safe ? [danger] : [danger, chosen].filter((card) => card !== undefined);
  const others = cards.filter((card) => card !== chosen);
  const sooner = others.some((card) => card.safe && card.payments[0].date < chosen.payments[0].date);
  const pick = (kind: OptionKind, button: HTMLElement) => {
    // The button goes with its row, so the reader is taken to the new decision.
    const article = button.closest("article");
    changeTurn(turn.id, (draft) => {
      draft.pick = kind;
    });
    article?.focus({ preventScroll: true });
    article?.scrollIntoView({ block: "start" });
  };
  // "Not today" is no moment for a thumbs up, even with a safe day to wait for. Priya only shows the answer then.
  const waits = chosen?.safe && paidInFull.includes(chosen.kind);
  return (
    <div className="answer-body">
      <Verdict
        view={view}
        title={title}
        safe={waits ? undefined : chosen?.safe}
        turn={other ? undefined : turn}
        saidBelow={danger && !other && !chosen.laterWarning}
      >
        {why}
      </Verdict>
      <div className="outcomes">
        {shown.map((card) => (
          <Outcome
            key={card.kind}
            view={view}
            safe={card.safe}
            title={ifTitle(card, state, view)}
            lowest={card.lowest}
            state={state}
            afterPaying
            note={effectOnGoals(card, view)}
          />
        ))}
      </div>
      {turn.readBy === "ai" && <p className="muted">{t("readAs", { a: formatMoney(inputs.price) })}</p>}
      {shown.length > 0 && (
        <Part title={t("dailyBalance")} className="card">
          <DailyBalance view={view} state={state} lines={shown.map((card) => ({
            name: ifTitle(card, state, view), safe: card.safe, days: card.days, paidOn: card.payments[0].date,
          }))} />
        </Part>
      )}
      {others.length > 0 && (
        <Part title={t(sooner ? "waysSooner" : "waysOther", { n: others.length })} className="ways">
          <ul>
            {others.map((card) => (
              <li key={card.kind}>
                <b>{optionName(card, state, view)}</b>
                <span>
                  {optionDetail(card, inputs.price, view)}
                  <small>{t("costsInAll", { a: formatMoney(card.totalCost) })}</small>
                </span>
                <Safety safe={card.safe} t={t} />
                <Button look="link" aria-label={`${t("seeThis")}: ${optionName(card, state, view)}`} onClick={(event) => pick(card.kind, event.currentTarget)}>
                  {t("seeThis")}
                </Button>
              </li>
            ))}
          </ul>
        </Part>
      )}
      {chosen && (
        <Workings turn={turn} view={view}>
          <Views
            label={title}
            views={[
              {
                key: "why",
                name: t("viewWhy"),
                body: <MoneyStory key={chosen.kind} story={purchaseStory(state, chosen, view)} view={view} />,
              },
              {
                key: "balance",
                name: t("viewBalance"),
                body: <BalanceChart view={view} state={state} days={chosen.days} domain={domain} />,
              },
              // The dates assume the money is paid, which an unsafe way can't do, so they would mislead.
              chosen.safe && {
                key: "goals",
                name: t("goalsTitle"),
                body: <GoalList view={view} state={chosen.after} saving={chosen.saving} before={before} wide />,
              },
            ]}
          />
        </Workings>
      )}
      <details key={String(result.wantsEmi)} className="fold" open={result.wantsEmi || !chosen}>
        <summary>{t(result.wantsEmi ? "addEmi" : "changeNumbers")}</summary>
        <PurchaseForm turn={turn} result={result} view={view} />
      </details>
    </div>
  );
}

function PurchaseForm({
  turn,
  result: { inputs },
  view: { t, state },
}: Pick<AnswerProps<"purchase">, "turn" | "result" | "view">) {
  const [error, setError] = useState<TextKey | null>(null);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const wrong = unreadable(event.currentTarget);
    if (wrong) return setError(wrong);
    const form = new FormData(event.currentTarget);
    const [price, months, perMonth, payToday, cheaper] = ["price", "months", "perMonth", "payToday", "cheaper"].map(
      (name) => readNumber(form.get(name)),
    );
    const hasEmi = !Number.isNaN(months) || !Number.isNaN(perMonth);
    if (!(price > 0)) return setError("errPrice");
    if (hasEmi && !(Number.isInteger(months) && months > 0 && months <= 120 && perMonth > 0)) return setError("errEmi");
    if (!Number.isNaN(cheaper) && !(cheaper > 0 && cheaper < price)) return setError("errCheaper");
    const emi = hasEmi ? { months, perMonth, payToday: Math.max(0, payToday || 0) } : undefined;
    if (emi && !coversPrice(emi, price)) return setError("errEmiLow");
    if (emi && outlastsPay(state, emi)) return setError("errEmiLong");
    setError(null);
    const next: PurchaseRequest = {
      ...inputs,
      price,
      emi,
      cheaperPrice: Number.isNaN(cheaper) ? undefined : cheaper,
    };
    changeTurn(turn.id, (draft) => {
      draft.result = { tool: "purchase", inputs: next, wantsEmi: false };
      // Worked out again from today's numbers. A goal deleted since can't pay for it.
      draft.state = state;
      if (!state.goals.some(({ id }) => id === next.goalId)) delete next.goalId;
      draft.reply = undefined;
      draft.pick = undefined;
      draft.changed = true;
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
  );
}
