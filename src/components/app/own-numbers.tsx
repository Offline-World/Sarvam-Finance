"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import type { TextKey } from "@/i18n";
import { addMonths } from "@/lib/money/dates";
import { sampleCategories } from "@/lib/money/sample";
import type { Goal, Habit, Recurring } from "@/lib/money/types";
import { confirmedPaper } from "./payslip";
import { newId, replaceApp, sampleApp, todayInIndia, type AppState } from "./store";
import { sampleName } from "./sample-names";
import { Button, Dialog, Field, readNumber, unreadable } from "./ui";
import { useApp, type AppView } from "./use-app";

const usualBills: TextKey[] = ["billRent", "billPower", "billPhone"];

/** Days after payday, staying within day 28 so it exists in every month. After a payday at the end of a month it is early in the next one. */
const afterPayday = (payday: number, days: number) => (payday + days <= 28 ? payday + days : days);

/** An empty box counts as 0. Text that isn't a number gives NaN, which no check lets through. */
const amountIn = (form: FormData, name: string) =>
  String(form.get(name) ?? "").trim() ? readNumber(form.get(name)) : 0;
const textIn = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

type Core = AppState["core"];
interface Rows {
  bills: string[];
  goals: string[];
}

/** The same shape as the sample, so every page and every answer works from it in the same way. */
export function readOwnNumbers(
  form: FormData,
  rows: Rows,
  names: { salary: string; other: string },
): { error: TextKey } | { core: Core } {
  const [pay, payday] = [amountIn(form, "pay"), amountIn(form, "payday")];
  const [balance, minimumBalance, monthlySaving, saved, target] = [
    "balance",
    "minimum",
    "saving",
    "reserve",
    "reserveTarget",
  ].map((name) => amountIn(form, name));
  if (!textIn(form, "balance") || Number.isNaN(balance) || !(pay > 0)) return { error: "errOwnNeeds" };
  if (!isDay(payday)) return { error: "errDay" };
  if (![minimumBalance, monthlySaving, saved, target].every((amount) => amount >= 0)) return { error: "errOwnAmount" };

  const recurring: Recurring[] = [
    { id: "salary", name: names.salary, direction: "in", amount: pay, day: payday, flexibility: "fixed" },
  ];
  for (const id of rows.bills) {
    const [name, amount] = [textIn(form, `bill-name-${id}`), amountIn(form, `bill-amount-${id}`)];
    // A suggested bill left without an amount is one they don't have.
    if (amount === 0) continue;
    if (!name || !(amount > 0)) return { error: "errBill" };
    const day = textIn(form, `bill-day-${id}`) ? amountIn(form, `bill-day-${id}`) : afterPayday(payday, 2);
    if (!isDay(day)) return { error: "errDay" };
    recurring.push({
      id,
      name,
      direction: "out",
      amount,
      day,
      flexibility: form.has(`bill-stop-${id}`) ? "stoppable" : "fixed",
    });
  }

  const habits: Habit[] = [];
  for (const { id, name, flexibility } of [
    ...sampleCategories,
    { id: "other", name: names.other, flexibility: "fixed" as const },
  ]) {
    const perDay = amountIn(form, `daily-${id}`);
    if (!(perDay >= 0)) return { error: "errOwnAmount" };
    if (perDay === 0 && id === "other") continue;
    // Half is a starting point. Plan shows it, and it can be changed there.
    const canDrop = flexibility === "reducible" && perDay > 0;
    habits.push(
      canDrop
        ? { id, name, perDay, flexibility, minPerDay: Math.round(perDay / 2) }
        : { id, name, perDay, flexibility: "fixed" },
    );
  }

  const goals: Goal[] = [];
  for (const id of rows.goals) {
    const [name, cost, put] = [
      textIn(form, `goal-name-${id}`),
      amountIn(form, `goal-cost-${id}`),
      amountIn(form, `goal-saved-${id}`),
    ];
    if (!name && cost === 0) continue;
    const wantedBy = textIn(form, `goal-by-${id}`);
    if (!name || !(cost > 0) || !(put >= 0) || !wantedBy) return { error: "errGoalRow" };
    if (wantedBy < todayInIndia()) return { error: "errGoalPast" };
    goals.push({ id, name, target: cost, saved: put, wantedBy, share: 1 });
  }

  return {
    core: {
      today: todayInIndia(),
      balance,
      minimumBalance,
      recurring,
      habits,
      goals: goals.map((goal) => ({ ...goal, share: Math.round(100 / goals.length) })),
      reserve: { target, saved },
      monthlySaving,
      savingDay: afterPayday(payday, 1),
    },
  };
}

const isDay = (day: number) => Number.isInteger(day) && day >= 1 && day <= 31;

/** Starting with someone's own numbers. The papers they added stay, and everything made up goes. */
export function ownApp(app: AppState, core: Core): AppState {
  return {
    ...sampleApp(app.role, app.language),
    mode: "own",
    edited: true,
    entries: [],
    core,
    // The shop in the sample has an order, which isn't theirs.
    orders: [],
    papers: app.papers.filter((item) => !item.sample),
    businessPapers: app.businessPapers.filter((item) => !item.sample),
    // The plan is new, so no statement has set anything in it.
    payouts: app.payouts.filter((item) => !item.sample).map((item) => ({ ...item, applied: undefined })),
  };
}

export function OwnNumbers({ onClose }: { onClose: () => void }) {
  const view = useApp();
  return view.app.mode === "own" ? (
    <OwnMenu view={view} onClose={onClose} />
  ) : (
    <OwnForm view={view} onClose={onClose} />
  );
}

/** Someone who has set up already changes one thing at a time in Plan, so nothing else is lost. */
function OwnMenu({ view: { t, language }, onClose }: { view: AppView; onClose: () => void }) {
  const router = useRouter();
  return (
    <Dialog onClose={onClose} label={t("myNumbers")}>
      <div className="stack">
        <h2 className="dialog-title">{t("myNumbers")}</h2>
        <p>{t("ownInPlan")}</p>
        <div className="row">
          <Button
            look="main"
            onClick={() => {
              onClose();
              router.push("/plan");
            }}
          >
            {t("ownOpenPlan")}
          </Button>
          <Button onClick={onClose}>{t("cancel")}</Button>
        </div>
        <Restart t={t} language={language} onDone={onClose} />
      </div>
    </Dialog>
  );
}

function Restart({ t, language, onDone }: { t: AppView["t"]; language: AppView["language"]; onDone: () => void }) {
  return (
    <div className="restart">
      <p className="muted small">{t("restartHelp")}</p>
      <Button
        look="link"
        onClick={() => {
          replaceApp(sampleApp(language), t("sampleBack"));
          onDone();
        }}
      >
        {t("sampleRestart")}
      </Button>
    </div>
  );
}

function OwnForm({ view, onClose }: { view: AppView; onClose: () => void }) {
  const router = useRouter();
  const { t, app, language } = view;
  const [error, setError] = useState<TextKey | null>(null);
  const [bills, setBills] = useState(() => usualBills.map((name) => ({ id: newId(), name: t(name) })));
  const [goals, setGoals] = useState(() => [newId()]);
  const paper = confirmedPaper({ ...app, papers: app.papers.filter((item) => !item.sample && item.kind !== "tax") });
  const changed = app.edited || app.papers.length > 0 || app.businessPapers.length > 0 || app.payouts.length > 0 || app.turns.length > 0;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const wrong = unreadable(event.currentTarget);
    if (wrong) return setError(wrong);
    const rows = { bills: bills.map(({ id }) => id), goals };
    const read = readOwnNumbers(new FormData(event.currentTarget), rows, { salary: t("ownSalary"), other: t("other") });
    if ("error" in read) return setError(read.error);
    replaceApp(ownApp(app, read.core), t("ownDone"));
    onClose();
    router.push("/today");
  };

  return (
    <Dialog onClose={onClose} label={t("own")} wide>
      <form onSubmit={submit} className="stack own-form" noValidate>
        <div>
          <h2 className="dialog-title">{t("own")}</h2>
          <p className="muted">{t("ownIntro")}</p>
        </div>
        <Group title={t("moneyNow")}>
          <div className="fields">
            <Box name="balance" label={t("ownBalance")} />
            <Box name="minimum" label={t("minKeep")} value={5_000} />
            <Box name="pay" label={t("ownPay")} value={paper?.fields.net} />
            <Box
              name="payday"
              label={t("ownPayday")}
              value={paper?.fields.paidOn ? Number(paper.fields.paidOn.slice(8)) : 1}
            />
          </div>
        </Group>
        <Group title={t("ownBillsTitle")} help={t("ownBillsHelp")}>
          {bills.map(({ id, name }) => (
            <div key={id} className="own-row">
              <Field label={t("name")}>
                <input name={`bill-name-${id}`} maxLength={40} defaultValue={name} />
              </Field>
              <Box name={`bill-amount-${id}`} label={t("amountMonthly")} />
              <Box name={`bill-day-${id}`} label={t("dayLabel")} />
              <label className="tick">
                <input type="checkbox" name={`bill-stop-${id}`} />
                <span>{t("ownCouldStop")}</span>
              </label>
              <RemoveRow
                t={t}
                name={name || t("bill")}
                onClick={() => setBills(bills.filter((bill) => bill.id !== id))}
              />
            </div>
          ))}
          <p className="muted small">{t("ownBillDay")}</p>
          <div>
            <Button onClick={() => setBills([...bills, { id: newId(), name: "" }])}>{t("ownAddBill")}</Button>
          </div>
        </Group>
        <Group title={t("everyday")} help={t("ownDailyHelp")}>
          <div className="fields">
            {sampleCategories.map(({ id, name }) => [id, sampleName(name, language)]).map(([id, name]) => (
              <Box key={id} name={`daily-${id}`} label={name} />
            ))}
            <Box name="daily-other" label={t("other")} />
          </div>
        </Group>
        <Group title={t("ownSavingTitle")}>
          <div className="fields">
            <Box name="saving" label={t("ownSaving")} />
            <Box name="reserve" label={t("ownReserve")} />
            <Box name="reserveTarget" label={t("ownReserveTarget")} />
          </div>
        </Group>
        <Group title={t("goalsTitle")}>
          {goals.map((id) => (
            <div key={id} className="own-row">
              <Field label={t("ownGoal")}>
                <input name={`goal-name-${id}`} maxLength={40} />
              </Field>
              <Box name={`goal-cost-${id}`} label={t("ownTarget")} />
              <Box name={`goal-saved-${id}`} label={t("savedSoFar")} />
              <Field label={t("wantedByLabel")}>
                <input
                  name={`goal-by-${id}`}
                  type="date"
                  min={todayInIndia()}
                  defaultValue={addMonths(todayInIndia(), 12)}
                />
              </Field>
              <RemoveRow t={t} name={t("goal")} onClick={() => setGoals(goals.filter((goal) => goal !== id))} />
            </div>
          ))}
          <div>
            <Button onClick={() => setGoals([...goals, newId()])}>{t("addGoal")}</Button>
          </div>
        </Group>
        {/* Stays in view, so saving never needs a scroll to the end. */}
        <div className="own-actions">
          <p className="error" role="alert">
            {error && t(error)}
          </p>
          <div className="row">
            <Button look="main" type="submit">
              {t("ownSave")}
            </Button>
            <Button onClick={onClose}>{t("cancel")}</Button>
          </div>
        </div>
        {changed && <Restart t={t} language={language} onDone={onClose} />}
      </form>
    </Dialog>
  );
}

function Group({ title, help, children }: { title: string; help?: string; children: ReactNode }) {
  return (
    <fieldset className="own-group">
      <legend>{title}</legend>
      {help && <p className="muted small">{help}</p>}
      {children}
    </fieldset>
  );
}

function Box({ name, label, value }: { name: string; label: string; value?: number | string }) {
  return (
    <Field label={label}>
      <input name={name} inputMode="decimal" defaultValue={value} />
    </Field>
  );
}

function RemoveRow({ t, name, onClick }: { t: AppView["t"]; name: string; onClick: () => void }) {
  return (
    <Button look="link" aria-label={`${t("remove")}: ${name}`} onClick={onClick}>
      {t("remove")}
    </Button>
  );
}
