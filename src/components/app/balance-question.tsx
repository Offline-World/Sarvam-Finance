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

/** Above a page that starts from a balance saved on an earlier day: which one it is, and a way to change it. It never stands in the way. */
export function BalanceNote({ view, today }: { view: AppView; today: ISODate }) {
  const { t, app, state, longDate } = view;
  const { core } = app;
  const [open, setOpen] = useState(false);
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
    <div className="balance-note">
      <p>
        {t("balanceWas", { a: formatMoney(core.balance), d: longDate(core.today) })}{" "}
        {!open && <Button look="link" onClick={() => setOpen(true)}>{t("balanceUpdate")}</Button>}
      </p>
      {open && <form onSubmit={submit} noValidate>
        <div className="row">
          <Field label={t("ownBalance")}>
            <input name="balance" inputMode="text" autoComplete="off" autoFocus />
          </Field>
          <Button look="main" type="submit">{t("save")}</Button>
          <Button onClick={() => setOpen(false)}>{t("cancel")}</Button>
        </div>
        <p className="error" role="alert">
          {error && t(error)}
        </p>
        {saved && (
          <p className="muted small">
            {t("balanceSavings")} <Link href="/plan">{t("openPlan")}</Link>
          </p>
        )}
      </form>}
    </div>
  );
}
