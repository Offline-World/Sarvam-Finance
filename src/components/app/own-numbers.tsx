"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { TextKey } from "@/i18n";
import { addMonths } from "@/lib/money/dates";
import { replaceApp, sampleApp, todayInIndia, type AppState } from "./store";
import { Button, Dialog, Field, readNumber } from "./ui";
import { useApp } from "./use-app";

const amounts = ["pay", "payday", "balance", "minimum", "bills", "daily", "saving", "reserve", "target"] as const;
type Amounts = Record<(typeof amounts)[number], number>;

const labels: Record<keyof Amounts, TextKey> = {
  pay: "ownPay",
  payday: "ownPayday",
  balance: "ownBalance",
  minimum: "minKeep",
  bills: "ownBills",
  daily: "ownDaily",
  saving: "ownSaving",
  reserve: "ownReserve",
  target: "ownTarget",
};

const RESERVE_MONTHS = 3;
/** Days after payday, staying within day 28 so it exists in every month. */
const afterPayday = (payday: number, days: number) => ((payday + days - 1) % 28) + 1;

function ownApp(language: AppState["language"], n: Amounts, goal: string): AppState {
  const today = todayInIndia();
  return {
    ...sampleApp(language),
    mode: "own",
    edited: true,
    entries: [],
    core: {
      today,
      balance: n.balance,
      minimumBalance: n.minimum,
      recurring: [
        { id: "salary", name: "Salary", direction: "in", amount: n.pay, day: n.payday, flexibility: "fixed" },
        ...(n.bills > 0
          ? [
              {
                id: "bills",
                name: "Rent and fixed bills",
                direction: "out" as const,
                amount: n.bills,
                day: afterPayday(n.payday, 4),
                flexibility: "fixed" as const,
              },
            ]
          : []),
      ],
      habits: [
        {
          id: "daily",
          name: "Everyday spending",
          perDay: n.daily,
          flexibility: "reducible",
          minPerDay: Math.round(n.daily * 0.8),
        },
      ],
      reserve: { target: n.pay * RESERVE_MONTHS, saved: n.reserve },
      goals: [{ id: "goal", name: goal, target: n.target, saved: 0, wantedBy: addMonths(today, 12), share: 100 }],
      monthlySaving: n.saving,
      savingDay: afterPayday(n.payday, 1),
    },
  };
}

export function OwnNumbers({ onClose }: { onClose: () => void }) {
  const view = useApp();
  const router = useRouter();
  const [error, setError] = useState<TextKey | null>(null);
  if (!view) return null;
  const { t, app, language } = view;
  const { core } = app;
  const own = app.mode === "own";
  const start: Partial<Amounts> = own
    ? {
        pay: core.recurring.find((item) => item.id === "salary")?.amount,
        payday: core.recurring.find((item) => item.id === "salary")?.day,
        balance: core.balance,
        minimum: core.minimumBalance,
        bills: core.recurring.find((item) => item.id === "bills")?.amount ?? 0,
        daily: core.habits[0]?.perDay,
        saving: core.monthlySaving,
        reserve: core.reserve.saved,
        target: core.goals[0]?.target,
      }
    : { payday: 1, minimum: 5_000 };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const n = Object.fromEntries(amounts.map((name) => [name, readNumber(form.get(name))])) as Amounts;
    const goal = String(form.get("goal")).trim();
    if (!goal || amounts.some((name) => Number.isNaN(n[name]))) return setError("errFillAll");
    if (!Number.isInteger(n.payday) || n.payday < 1 || n.payday > 31) return setError("errDay");
    if (n.pay <= 0 || n.target <= 0 || amounts.some((name) => name !== "balance" && n[name] < 0))
      return setError("errPositive");
    replaceApp(ownApp(language, n, goal), t("ownDone"));
    onClose();
    router.push("/today");
  };

  return (
    <Dialog onClose={onClose} label={t("own")}>
      <form onSubmit={submit} className="stack" noValidate>
        <h2 className="dialog-title">{t("own")}</h2>
        <p className="muted">{t("ownIntro")}</p>
        <div className="fields">
          {amounts.slice(0, -1).map((name) => (
            <Field key={name} label={t(labels[name])}>
              <input name={name} inputMode="numeric" defaultValue={start[name]} />
            </Field>
          ))}
          <Field label={t("ownGoal")}>
            <input name="goal" maxLength={40} defaultValue={own ? core.goals[0]?.name : ""} />
          </Field>
          <Field label={t("ownTarget")}>
            <input name="target" inputMode="numeric" defaultValue={start.target} />
          </Field>
        </div>
        <p className="error" role="alert">
          {error && t(error)}
        </p>
        <div className="row">
          <Button look="main" type="submit">
            {t("ownSave")}
          </Button>
          <Button onClick={onClose}>{t("cancel")}</Button>
          {(own || app.edited) && (
            <Button
              look="link"
              onClick={() => {
                replaceApp(sampleApp(language), t("sampleBack"));
                onClose();
              }}
            >
              {t("sampleRestart")}
            </Button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
