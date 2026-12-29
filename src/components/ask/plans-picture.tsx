import type { ReactNode } from "react";
import { formatMoney } from "@/i18n";
import { addMonths } from "@/lib/money/dates";
import { daysAfter, whatIf, type Change } from "@/lib/money/explain";
import { forecast, HORIZON_MONTHS, isSafe, lowestPoint } from "@/lib/money/forecast";
import type { PurchaseRequest } from "@/lib/money/purchase";
import type { MoneyState } from "@/lib/money/types";
import type { AppView } from "../app/use-app";
import { DailyBalance, type DailyLine } from "./daily-balance";
import { effectOnGoals, ifTitle, purchaseCards } from "./options";
import { Outcome } from "./outcome";

interface Way extends DailyLine {
  note?: string;
}

/** What a change does, in a few words: "Pay ₹20,000 on 1 February 2027 + Pause saving". */
export function changeTitle(change: Change, state: MoneyState, { t, longDate }: Pick<AppView, "t" | "longDate">): string {
  const { balanceToday, oneOff, newBill, amounts = [], moveToGoal: move, monthlySaving, monthsWithoutIncome } = change;
  const nameOf = (id: string) => [...state.recurring, ...state.habits, ...state.goals].find((item) => item.id === id)?.name ?? t("reserve");
  return [
    balanceToday !== undefined && t("optBank", { a: formatMoney(balanceToday) }),
    oneOff && t(oneOff.direction === "out" ? "optPay" : "optGet", { a: formatMoney(oneOff.amount), d: longDate(oneOff.date) }),
    newBill && t("optBill", { a: formatMoney(newBill.amount) }),
    ...amounts.map(({ id, perMonth }) => t("optLine", { n: nameOf(id), a: formatMoney(perMonth) })),
    move && t("optMove", { a: formatMoney(move.amount), n: nameOf(move.goalId) }),
    monthlySaving !== undefined && (monthlySaving === 0 ? t("optNoSave") : t("optSave", { a: formatMoney(monthlySaving) })),
    monthsWithoutIncome !== undefined && t("optNoIncome", { n: monthsWithoutIncome }),
  ].filter(Boolean).join(" + ");
}

const wayFor = (change: Change, state: MoneyState, view: AppView): Way => {
  const days = daysAfter(state, change);
  return { name: changeTitle(change, state, view), days, safe: isSafe(state, days), paidOn: change.oneOff?.date };
};

/** A safe way to pay for the same thing, when none of the ways asked about is. */
function suggestion(changes: Change[], state: MoneyState, view: AppView): Way | undefined {
  const paying = changes.find(({ oneOff }) => oneOff?.direction === "out");
  if (!paying) return undefined;
  const from = { ...state, balance: paying.balanceToday ?? state.balance };
  // A change doesn't say what the money is for, and "pay" fits everything.
  const [best] = purchaseCards(from, { price: paying.oneOff!.amount, purpose: "pay" });
  if (!best?.safe) return undefined;
  return { name: `${view.t("priyaIdea")}: ${ifTitle(best, state, view)}`, days: best.days, safe: true, paidOn: best.payments[0].date, note: effectOnGoals(best, view) };
}

/** Every way that was looked at: what each leads to, on a coin, and all of them on one year. */
function Ways({ ways, state, view, planned, children }: {
  ways: Way[];
  state: MoneyState;
  view: AppView;
  planned?: DailyLine;
  /** Shown in place of the coins, when the tightest day isn't what tells the ways apart. */
  children?: ReactNode;
}) {
  // What goes wrong comes first, and the way out after it.
  const shown = ways.toSorted((a, b) => Number(a.safe) - Number(b.safe));
  const end = addMonths(state.today, HORIZON_MONTHS);
  return (
    <div className="picture is-ways">
      {children ?? <div className="outcomes">
        {shown.map(({ name, safe, days, note }) => {
          const { date, low } = lowestPoint(days.filter((day) => day.date <= end));
          return <Outcome key={name} view={view} safe={safe} title={name} lowest={{ date, amount: low }} state={state} afterPaying note={note} />;
        })}
      </div>}
      <section className="card part">
        <h3>{view.t("dailyBalance")}</h3>
        <DailyBalance view={view} state={state} lines={planned ? [planned, ...shown] : shown} />
      </section>
    </div>
  );
}

/** Changes every month, such as stopping the gym or eating out less, differ in what they leave each month. */
function LeftEachMonth({ changes, state, view }: { changes: Change[]; state: MoneyState; view: AppView }) {
  const { t } = view;
  const results = changes.map((change) => ({ name: changeTitle(change, state, view), result: whatIf(state, change) }));
  const rows = [
    { name: t("picPlanned"), amount: results[0].result.before.leftEachMonthAfterSaving },
    ...results.map(({ name, result }) => ({ name, amount: result.after.leftEachMonthAfterSaving })),
  ];
  const most = Math.max(1, ...rows.map(({ amount }) => amount));
  return (
    <section className="picture-compare">
      <h3>{t("picEachMonth")}</h3>
      {rows.map(({ name, amount }, i) => (
        <div key={name} data-changed={i > 0 || undefined} data-low={amount < 0 || undefined}>
          <span>{name}</span>
          <span className="picture-track" aria-hidden="true"><i style={{ width: `${(100 * Math.max(0, amount)) / most}%` }} /></span>
          <strong>{formatMoney(amount)}</strong>
        </div>
      ))}
    </section>
  );
}
const isMonthly = ({ balanceToday, oneOff, moveToGoal, monthsWithoutIncome }: Change) =>
  balanceToday === undefined && !oneOff && !moveToGoal && monthsWithoutIncome === undefined;

/** One or more changes to the plan, side by side. */
export function ChangesPicture({ changes, state, view }: { changes: Change[]; state: MoneyState; view: AppView }) {
  const ways = changes.map((change) => wayFor(change, state, view)).filter(({ name }, i, all) => all.findIndex((way) => way.name === name) === i);
  const better = ways.some(({ safe }) => safe) ? undefined : suggestion(changes, state, view);
  // With one change and nothing to put beside it, the plan as it is shows what the change does.
  const planned = ways.length === 1 && !better ? { name: view.t("picPlanned"), days: forecast(state), safe: true, planned: true } : undefined;
  const monthly = ways.length > 1 && changes.every(isMonthly) && ways.every(({ safe }) => safe);
  return (
    <Ways ways={better ? [...ways, better] : ways} state={state} view={view} planned={planned}>
      {monthly ? <LeftEachMonth changes={changes} state={state} view={view} /> : undefined}
    </Ways>
  );
}

/** Two or more things to pay for, each in its best way, or on the day that was asked about. */
export function PurchasesPicture({ requests, state, view }: { requests: PurchaseRequest[]; state: MoneyState; view: AppView }) {
  const ways = requests.flatMap((request): Way[] => {
    const cards = purchaseCards(state, request);
    const card = cards.find(({ payments }) => payments[0].date === request.payOn) ?? cards[0];
    if (!card) return [];
    return [{ name: `${formatMoney(request.price)}: ${ifTitle(card, state, view)}`, days: card.days, safe: card.safe, paidOn: card.payments[0].date, note: effectOnGoals(card, view) }];
  });
  return ways.length > 0 ? <Ways ways={ways} state={state} view={view} /> : null;
}
