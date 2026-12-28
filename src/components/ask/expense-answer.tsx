import Link from "next/link";
import { useState, type FormEvent } from "react";
import { formatMoney, type TextKey } from "@/i18n";
import { sampleCategories } from "@/lib/money/sample";
import { changesBalance, lastDay, newId, update } from "../app/store";
import { sampleName } from "../app/sample-names";
import { Button, Field, readNumber, Select, unreadable } from "../app/ui";
import { changeTurn, type AnswerProps } from "./answer-parts";
import { Frame, Verdict } from "./replies";

export function ExpenseAnswer({ turn, result: { draft }, view }: AnswerProps<"expense">) {
  const { t, app } = view;
  const latest = lastDay(app);
  const [category, setCategory] = useState(draft.category);
  const [error, setError] = useState<TextKey | null>(null);
  if (turn.outcome === "dismissed") return <Frame pose="invite" head={<p className="verdict">{t("notSaved")}</p>} />;
  if (turn.outcome === "applied")
    return (
      <div className="stack">
        <Verdict view={view} title={t("expenseAdded", { a: formatMoney(draft.amount) })}>
          {t(changesBalance(app, draft.date) ? "expenseAddedWhy" : "expenseEarlier")}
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
    const wrong = unreadable(event.currentTarget);
    if (wrong) return setError(wrong);
    const form = new FormData(event.currentTarget);
    const amount = readNumber(form.get("amount"));
    const date = String(form.get("date"));
    if (!(amount > 0)) return setError("errAmount");
    if (!date || date > latest) return setError("errPast");
    update((next) => {
      next.entries.push({ id: newId(), direction: "out", amount, category, date, oneOff: true });
      if (changesBalance(next, date)) next.core.balance -= amount;
      const own = next.turns.find(({ id }) => id === turn.id)!;
      own.result = { tool: "expense", draft: { amount, category, date } };
      own.outcome = "applied";
    }, t("expenseSaved"));
  };
  const options = [
    ...sampleCategories.map(({ id, name }) => ({ value: id, label: sampleName(name, view.language) })),
    { value: "other", label: t("other") },
  ];
  return (
    <div className="stack narrow-form">
      <Frame pose="invite" head={<h2 className="verdict">{t(draft.amount ? "addQ" : "logExpense")}</h2>}>
        <p className="lead">{turn.reply?.text ?? t(draft.amount ? "addWhy" : "addEmptyHelp")}</p>
      </Frame>
      <form onSubmit={submit} className="stack" noValidate>
        <div className="fields">
          <Field label={t("amount")}>
            <input name="amount" inputMode="numeric" defaultValue={draft.amount || ""} autoFocus={!draft.amount} />
          </Field>
          <div className="field">
            <span>{t("whatFor")}</span>
            <Select ariaLabel={t("whatFor")} options={options} value={category} onChange={setCategory} />
          </div>
          <Field label={t("when")}>
            <input name="date" type="date" max={latest} defaultValue={draft.date} />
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
