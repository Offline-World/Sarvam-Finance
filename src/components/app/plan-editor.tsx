"use client";

import { useState, type FormEvent } from "react";
import type { TextKey } from "@/i18n";
import { addMonths } from "@/lib/money/dates";
import type { Flexibility, Goal, Habit, Recurring } from "@/lib/money/types";
import { lastDay, newId, setBalance, update, type AppState } from "./store";
import { Button, Dialog, Field, readNumber, Select, unreadable } from "./ui";
import type { AppView } from "./use-app";

export type Editing =
  { kind: "now" } | { kind: "reserve" } | { kind: "habit"; id: string } | { kind: "goal"; id?: string } | { kind: "bill"; id?: string };

interface Props {
  view: AppView;
  editing: Editing;
  onClose: () => void;
}

type Read = (form: FormData) => { error: TextKey } | { change: (draft: AppState) => void };

const isDay = (day: number) => Number.isInteger(day) && day >= 1 && day <= 31;

export function PlanEditor({ view, editing, onClose }: Props) {
  if (editing.kind === "now") return <NowEditor view={view} onClose={onClose} />;
  if (editing.kind === "reserve") return <ReserveEditor view={view} onClose={onClose} />;
  if (editing.kind === "habit") return <HabitEditor view={view} onClose={onClose} id={editing.id} />;
  if (editing.kind === "goal") return <GoalEditor view={view} onClose={onClose} id={editing.id} />;
  return <BillEditor view={view} onClose={onClose} id={editing.id} />;
}

type EditorProps = Pick<Props, "view" | "onClose">;

function Editor({
  view: { t },
  title,
  read,
  onClose,
  onDelete,
  children,
}: EditorProps & {
  title: string;
  read: Read;
  onDelete?: (draft: AppState) => void;
  children: React.ReactNode;
}) {
  const [error, setError] = useState<TextKey | null>(null);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const wrong = unreadable(event.currentTarget);
    if (wrong) return setError(wrong);
    const result = read(new FormData(event.currentTarget));
    if ("error" in result) return setError(result.error);
    update(result.change, t("saved"));
    onClose();
  };
  return (
    <Dialog onClose={onClose} label={title}>
      <form onSubmit={submit} className="stack" noValidate>
        <h2 className="dialog-title">{title}</h2>
        <div className="fields">{children}</div>
        <p className="error" role="alert">
          {error && t(error)}
        </p>
        <div className="row">
          <Button look="main" type="submit">
            {t("save")}
          </Button>
          <Button onClick={onClose}>{t("cancel")}</Button>
          {onDelete && (
            <Button
              look="link"
              onClick={() => {
                update(onDelete, t("deleted"));
                onClose();
              }}
            >
              {t("delete")}
            </Button>
          )}
        </div>
      </form>
    </Dialog>
  );
}

function Amount({ name, label, value }: { name: string; label: string; value?: number }) {
  return (
    <Field label={label}>
      <input name={name} inputMode="numeric" defaultValue={value} />
    </Field>
  );
}

function NowEditor({ view, onClose }: EditorProps) {
  const {
    t,
    app: { core },
  } = view;
  const read: Read = (form) => {
    const [balance, monthlySaving, savingDay] = ["balance", "monthlySaving", "savingDay"].map((name) =>
      readNumber(form.get(name)),
    );
    if (Number.isNaN(balance) || !(monthlySaving >= 0)) return { error: "errFillAll" };
    if (!isDay(savingDay)) return { error: "errDay" };
    return {
      change: (draft) => {
        setBalance(draft, balance);
        Object.assign(draft.core, { monthlySaving, savingDay });
      },
    };
  };
  return (
    <Editor view={view} title={t("moneyNow")} read={read} onClose={onClose}>
      <Amount name="balance" label={t("ownBalance")} value={core.balance} />
      <Amount name="monthlySaving" label={t("savingBeforeCuts")} value={core.monthlySaving} />
      <Amount name="savingDay" label={t("savingDay")} value={core.savingDay} />
    </Editor>
  );
}

function ReserveEditor({ view, onClose }: EditorProps) {
  const {
    t,
    app: {
      core: { reserve },
    },
  } = view;
  const read: Read = (form) => {
    const [saved, target] = ["saved", "target"].map((name) => readNumber(form.get(name)));
    if (!(saved >= 0 && target >= 0)) return { error: "errFillAll" };
    return {
      change: (draft) => {
        draft.core.reserve = { saved, target };
      },
    };
  };
  return (
    <Editor view={view} title={t("reserve")} read={read} onClose={onClose}>
      <Amount name="saved" label={t("savedSoFar")} value={reserve.saved} />
      <Amount name="target" label={t("target")} value={reserve.target} />
    </Editor>
  );
}

/** Only for someone's own numbers. The sample's daily spending comes from its logged expenses. */
function HabitEditor({ view, onClose, id }: EditorProps & { id: string }) {
  const { t, app } = view;
  const habit = app.core.habits.find((item) => item.id === id);
  const [flexibility, setFlexibility] = useState<string>(habit?.flexibility ?? "fixed");
  if (!habit) return null;
  const read: Read = (form) => {
    const [perDay, minPerDay] = ["perDay", "minPerDay"].map((name) => readNumber(form.get(name)));
    if (!(perDay >= 0)) return { error: "errFillAll" };
    if (flexibility === "reducible" && !(minPerDay >= 0 && minPerDay < perDay)) return { error: "errLowest" };
    const next: Habit = {
      id,
      name: habit.name,
      perDay,
      flexibility: flexibility as Flexibility,
      ...(flexibility === "reducible" && { minPerDay }),
    };
    return {
      change: (draft) => {
        draft.core.habits = draft.core.habits.map((item) => (item.id === id ? next : item));
        // A cut was worked out from the old amount, so it no longer holds.
        draft.kept = draft.kept.filter((cut) => cut.itemId !== id);
      },
    };
  };
  return (
    <Editor view={view} title={habit.name} read={read} onClose={onClose}>
      <Amount name="perDay" label={t("ownDaily")} value={habit.perDay} />
      <div className="field">
        <span>{t("couldCut")}</span>
        <Select
          ariaLabel={t("couldCut")}
          value={flexibility}
          onChange={setFlexibility}
          options={[
            { value: "fixed", label: t("cutNo") },
            { value: "reducible", label: t("cutReduce") },
          ]}
        />
      </div>
      {flexibility === "reducible" && <Amount name="minPerDay" label={t("lowest")} value={habit.minPerDay} />}
    </Editor>
  );
}

function GoalEditor({ view, onClose, id }: EditorProps & { id?: string }) {
  const {
    t,
    state,
    app: { core },
  } = view;
  const goal = core.goals.find((item) => item.id === id);
  const earliest = lastDay(view.app);
  const read: Read = (form) => {
    const [target, saved, share] = ["target", "saved", "share"].map((name) => readNumber(form.get(name)));
    const next: Goal = {
      id: id ?? newId(),
      name: String(form.get("name")).trim(),
      target,
      saved,
      share,
      wantedBy: String(form.get("wantedBy")),
    };
    if (!next.name || !next.wantedBy || !(target > 0 && saved >= 0 && share > 0)) return { error: "errGoal" };
    // A date already passed can stay as it is, but a new one can't be in the past.
    if (next.wantedBy !== goal?.wantedBy && next.wantedBy < earliest) return { error: "errGoalPast" };
    return {
      change: (draft) => {
        const at = draft.core.goals.findIndex((item) => item.id === id);
        if (at < 0) draft.core.goals.push(next);
        else draft.core.goals[at] = { ...next, name: next.name === goal?.name ? draft.core.goals[at].name : next.name };
      },
    };
  };
  const remove = (draft: AppState) => {
    draft.core.goals = draft.core.goals.filter((item) => item.id !== id);
  };
  return (
    <Editor
      view={view}
      title={t(goal ? "changeGoal" : "addGoal")}
      read={read}
      onClose={onClose}
      onDelete={goal && remove}
    >
      <Field label={t("name")}>
        <input name="name" maxLength={40} defaultValue={goal?.name} />
      </Field>
      <Amount name="target" label={t("target")} value={goal?.target} />
      <Amount name="saved" label={t("savedSoFar")} value={goal?.saved ?? 0} />
      <Field label={t("wantedByLabel")}>
        <input name="wantedBy" type="date" min={earliest} defaultValue={goal?.wantedBy ?? addMonths(state.today, 12)} />
      </Field>
      <label className="field">
        <span>{t("share")}</span>
        <input name="share" inputMode="numeric" defaultValue={goal?.share ?? 50} aria-describedby="share-help" />
        <small id="share-help">{t("shareHelp")}</small>
      </label>
    </Editor>
  );
}

function BillEditor({ view, onClose, id }: EditorProps & { id?: string }) {
  const {
    t,
    app: { core },
  } = view;
  const bill = core.recurring.find((item) => item.id === id);
  const [direction, setDirection] = useState<string>(bill?.direction ?? "out");
  const [flexibility, setFlexibility] = useState<string>(bill?.flexibility ?? "fixed");
  const isBill = direction === "out";
  const read: Read = (form) => {
    const [amount, day, minAmount] = ["amount", "day", "minAmount"].map((name) => readNumber(form.get(name)));
    const next: Recurring = {
      id: id ?? newId(),
      name: String(form.get("name")).trim(),
      direction: isBill ? "out" : "in",
      amount,
      day,
      flexibility: isBill ? (flexibility as Flexibility) : "fixed",
    };
    if (!next.name || !(amount > 0)) return { error: "errBill" };
    if (!isDay(day)) return { error: "errDay" };
    if (next.flexibility === "reducible") {
      if (!(minAmount >= 0 && minAmount < amount)) return { error: "errLowest" };
      next.minAmount = minAmount;
    }
    const endsOn = String(form.get("endsOn"));
    // One that has already ended can stay as it is, but a new date in the past would make the bill vanish.
    if (endsOn && endsOn !== bill?.endsOn && endsOn < core.today) return { error: "errGoalPast" };
    if (endsOn) next.endsOn = endsOn;
    return {
      change: (draft) => {
        const at = draft.core.recurring.findIndex((item) => item.id === id);
        if (at < 0) draft.core.recurring.push(next);
        else draft.core.recurring[at] = { ...next, name: next.name === bill?.name ? draft.core.recurring[at].name : next.name };
        // A cut was worked out from the old amount, so it no longer holds.
        draft.kept = draft.kept.filter((cut) => cut.itemId !== id);
      },
    };
  };
  const remove = (draft: AppState) => {
    draft.core.recurring = draft.core.recurring.filter((item) => item.id !== id);
    draft.kept = draft.kept.filter((cut) => cut.itemId !== id);
  };
  return (
    <Editor
      view={view}
      title={t(bill ? "changeBill" : "addBill")}
      read={read}
      onClose={onClose}
      onDelete={bill && remove}
    >
      <Field label={t("name")}>
        <input name="name" maxLength={40} defaultValue={bill?.name} />
      </Field>
      <div className="field">
        <span>{t("kind")}</span>
        <Select
          ariaLabel={t("kind")}
          value={direction}
          onChange={setDirection}
          options={[
            { value: "out", label: t("bill") },
            { value: "in", label: t("income") },
          ]}
        />
      </div>
      <Amount name="amount" label={t("amountMonthly")} value={bill?.amount} />
      <Amount name="day" label={t("dayLabel")} value={bill?.day ?? 5} />
      {isBill && (
        <div className="field">
          <span>{t("couldCut")}</span>
          <Select
            ariaLabel={t("couldCut")}
            value={flexibility}
            onChange={setFlexibility}
            options={[
              { value: "fixed", label: t("cutNo") },
              { value: "reducible", label: t("cutReduce") },
              { value: "stoppable", label: t("cutStop") },
            ]}
          />
        </div>
      )}
      {isBill && flexibility === "reducible" && <Amount name="minAmount" label={t("lowest")} value={bill?.minAmount} />}
      <Field label={t("endsOn")}>
        <input name="endsOn" type="date" defaultValue={bill?.endsOn} />
      </Field>
    </Editor>
  );
}
