import { Edit02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode } from "react";
import { formatMoney, type TextKey } from "@/i18n";
import { sampleCategories } from "@/lib/money/sample";
import { monthlySurplus } from "@/lib/money/savings";
import { PlanEditor, type Editing } from "../app/plan-editor";
import { sampleName } from "../app/sample-names";
import { changesBalance, newId, update } from "../app/store";
import { Button, Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import { StartOwn } from "../priya/start";
import { MinimumCard } from "./minimum";
import { wordsFor } from "./words";
import "./numbers.css";

const RECENT = 15;

/** Everything the plan is worked out from, in cards. Pressing a line with a pencil changes it. */
export function Numbers({ view, editing, onEdit }: {
  view: AppView;
  editing: Editing | null;
  onEdit: (editing: Editing | null) => void;
}) {
  const { app, state, t, date } = view;
  const { core } = app;
  const { nth, day } = wordsFor(view);
  const router = useRouter();
  const line = (props: LineProps) => <NumberLine key={props.id} t={t} {...props} />;

  const coming = (state.dated ?? []).filter((item) => item.date > state.today).sort((a, b) => a.date.localeCompare(b.date));
  const due = coming.filter(({ direction }) => direction === "out");
  const owed = coming.filter(({ direction }) => direction === "in");
  /** A shop has a few payments with dates. A rider has pay every week, so only the next one is shown. */
  const isShop = app.role === "business";
  const dated = (items: typeof coming) =>
    items.map((item) =>
      line({ id: item.id, name: item.name, about: item.held ? t("planStopHeld", { d: day(item.date) }) : day(item.date), value: formatMoney(item.amount) }));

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
    <section className="numbers" aria-labelledby="numbers">
      <div className="numbers-head">
        <div>
          <h2 id="numbers">{t("planNumbers")}</h2>
          <p className="muted">{t("planPressLine")}</p>
        </div>
        <StartOwn view={view} />
      </div>
      <div className="numbers-columns">
        <div>
          <Card t={t} title="planMoneyCard" add="addBill" onAdd={() => onEdit({ kind: "bill" })}>
            {line({
              id: "balance",
              name: t("balanceOn", { d: date(core.today, { day: "numeric", month: "long" }) }),
              value: formatMoney(core.balance),
              onEdit: () => onEdit({ kind: "now" }),
            })}
            {!isShop && owed.slice(0, 1).map((item) =>
              line({ id: item.id, name: t("planNextPay"), about: day(item.date), value: `+${formatMoney(item.amount)}` }))}
            {core.recurring.map((bill) =>
              line({
                id: bill.id,
                name: bill.name,
                about: [
                  nth(bill.day),
                  bill.endsOn && t("until", { d: date(bill.endsOn) }),
                  bill.flexibility === "stoppable" && t("couldStop"),
                  bill.flexibility === "reducible" && t("couldDrop", { a: formatMoney(bill.minAmount ?? 0) }),
                  app.kept.some((cut) => cut.itemId === bill.id) && t("cutInPlan"),
                ].filter(Boolean).join(", "),
                value: `${bill.direction === "in" ? "+" : ""}${formatMoney(bill.amount)}`,
                onEdit: () => onEdit({ kind: "bill", id: bill.id }),
              }))}
            {/* A shop with only dated payments has no usual month. */}
            {(core.recurring.length > 0 || core.habits.length > 0) &&
              line({ id: "surplus", name: t("surplus"), value: formatMoney(monthlySurplus(state)) })}
          </Card>
          {due.length > 0 && <Card t={t} title="planDue">{dated(due)}</Card>}
        </div>
        <div>
          {isShop && owed.length > 0 && <Card t={t} title="planOwed">{dated(owed)}</Card>}
          <Card t={t} title="planEveryDay" add="logExpense" onAdd={logExpense} foot={<Recent view={view} />}>
            {state.habits.map((habit) => {
              const name = sampleName(habit.name, view.language);
              return line({
                id: habit.id,
                name,
                about: habit.flexibility === "reducible" ? t("couldDrop", { a: t("aDay", { a: formatMoney(habit.minPerDay ?? 0) }) }) : undefined,
                value: t("aDay", { a: formatMoney(habit.perDay) }),
                // The made-up person's daily spending is worked out from the expenses below.
                onEdit: app.mode === "own" ? () => onEdit({ kind: "habit", id: habit.id }) : undefined,
              });
            })}
          </Card>
        </div>
        <div>
          <Card
            t={t}
            title="goalsTitle"
            add="addGoal"
            onAdd={() => onEdit({ kind: "goal" })}
            foot={core.goals.length > 0 && <Link href="/savings">{t("planMore")}</Link>}
          >
            {line({
              id: "saving",
              name: t("savedMonthly"),
              about: [
                nth(core.savingDay),
                app.kept.length > 0 && t("fromCuts", { a: formatMoney(state.monthlySaving - core.monthlySaving) }),
              ].filter(Boolean).join(", "),
              value: formatMoney(state.monthlySaving),
              onEdit: () => onEdit({ kind: "now" }),
            })}
            {line({
              id: "reserve",
              name: t("reserve"),
              about: core.reserve.target > 0 && core.goals.length > 0 ? t("fillsFirst") : undefined,
              value: t("of", { a: formatMoney(core.reserve.saved), b: formatMoney(core.reserve.target) }),
              onEdit: () => onEdit({ kind: "reserve" }),
            })}
            {core.goals.map((goal) =>
              line({
                id: goal.id,
                name: goal.name,
                about: t("planBy", { d: date(goal.wantedBy) }),
                value: t("of", { a: formatMoney(goal.saved), b: formatMoney(goal.target) }),
                onEdit: () => onEdit({ kind: "goal", id: goal.id }),
              }))}
          </Card>
          <MinimumCard key={core.minimumBalance} view={view} />
        </div>
      </div>
      {editing && <PlanEditor view={view} editing={editing} onClose={() => onEdit(null)} />}
    </section>
  );
}

function Card({ t, title, add, onAdd, foot, children }: {
  t: AppView["t"];
  title: TextKey;
  /** What "+ Add" adds, for screen readers. */
  add?: TextKey;
  onAdd?: () => void;
  foot?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="panel number-card">
      <div className="number-head">
        <h3>{t(title)}</h3>
        {add && (
          <Button look="link" onClick={onAdd} aria-label={`${t("add")}: ${t(add)}`}>
            <Icon name="add" size={18} />
            {t("add")}
          </Button>
        )}
      </div>
      <ul>{children}</ul>
      {foot && <div className="number-foot">{foot}</div>}
    </section>
  );
}

interface LineProps {
  id: string;
  name: string;
  about?: string;
  value: string;
  /** Without it, the line can only be read. */
  onEdit?: () => void;
}

function NumberLine({ t, name, about, value, onEdit }: LineProps & { t: AppView["t"] }) {
  const words = (
    <>
      <span>
        {name}
        {about && <small>, {about}</small>}
      </span>
      <b>{value}</b>
    </>
  );
  return (
    <li>
      {onEdit ? (
        <button type="button" onClick={onEdit}>
          <span className="visually-hidden">{t("edit")}: </span>
          {words}
          <HugeiconsIcon icon={Edit02Icon} size={17} strokeWidth={2} aria-hidden="true" className="icon" />
        </button>
      ) : (
        <div>{words}</div>
      )}
    </li>
  );
}

function Recent({ view: { app, t, date, language } }: { view: AppView }) {
  const recent = [...app.entries].sort((a, b) => b.date.localeCompare(a.date)).slice(0, RECENT);
  const nameOf = (id: string) => sampleName(sampleCategories.find((category) => category.id === id)?.name ?? t("other"), language);
  return (
    <details>
      <summary>{t("recentEntries")}</summary>
      {recent.length === 0 && <p className="muted">{t("noEntries")}</p>}
      <ul className="lines">
        {recent.map((entry) => (
          <li key={entry.id}>
            <span>
              {nameOf(entry.category)}
              <small>{date(entry.date, { day: "numeric", month: "short" })}</small>
            </span>
            <b>-{formatMoney(entry.amount)}</b>
            <Button
              look="link"
              aria-label={`${t("delete")}: ${nameOf(entry.category)}, ${date(entry.date)}`}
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
  );
}
