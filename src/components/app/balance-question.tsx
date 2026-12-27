"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { formatMoney, type TextKey } from "@/i18n";
import { monthlyDates, type ISODate } from "@/lib/money/dates";
import { setBalance, todayInIndia, update } from "./store";
import { Button, Field, readNumber } from "./ui";
import type { AppView } from "./use-app";
import "./balance-question.css";

const RECHECK_MS = 60_000;

/** A tab can stay open past midnight, so the day is checked again when someone returns to it, and every minute. */
export function watchDay(listener: () => void) {
  document.addEventListener("visibilitychange", listener);
  window.addEventListener("focus", listener);
  const timer = setInterval(listener, RECHECK_MS);
  return () => {
    document.removeEventListener("visibilitychange", listener);
    window.removeEventListener("focus", listener);
    clearInterval(timer);
  };
}

/** Today in India. Null on the server, which can't know when the page will be read. */
export function useToday(): ISODate | null {
  return useSyncExternalStore(watchDay, todayInIndia, () => null);
}

/** Shown in place of a page whose answers would start from an old balance. */
export function BalanceQuestion({ view, today }: { view: AppView; today: ISODate }) {
  const { t, app, state, longDate } = view;
  const { core } = app;
  const [error, setError] = useState<TextKey | null>(null);
  const saved = state.monthlySaving > 0 && monthlyDates(core.today, today, core.savingDay).length > 0;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get("balance")).trim();
    const balance = readNumber(new FormData(event.currentTarget).get("balance"));
    if (!Number.isFinite(balance)) return setError(text ? "errAmountShape" : "errBalance");
    update((draft) => setBalance(draft, balance), t("saved"));
  };

  return (
    <div className="page">
      <form onSubmit={submit} className="panel is-padded stack balance-question" noValidate>
        <h1>{t("balanceAsk")}</h1>
        <p className="lead">{t("balanceWas", { a: formatMoney(core.balance), d: longDate(core.today) })}</p>
        <Field label={t("ownBalance")}>
          <input name="balance" inputMode="text" autoComplete="off" autoFocus />
        </Field>
        <p className="error" role="alert">
          {error && t(error)}
        </p>
        <div>
          <Button look="main" type="submit">
            {t("save")}
          </Button>
        </div>
        {saved && (
          <p className="muted small">
            {t("balanceSavings")} <Link href="/plan">{t("openPlan")}</Link>
          </p>
        )}
      </form>
    </div>
  );
}
