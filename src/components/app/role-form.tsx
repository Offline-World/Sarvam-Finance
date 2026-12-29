import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import type { Language, TextKey } from "@/i18n";
import type { ShownRole } from "@/lib/money/roles";
import { DAY_OF, minimumFor, PAGE_FOR, planOf, skipped, type Dated, type Given } from "../priya/plan";
import { SPENDING, spendingName } from "../priya/readback";
import { amountIn, Box, Group, isDay, ownApp, textIn } from "./own-numbers";
import { replaceApp } from "./store";
import { Button, Dialog, unreadable } from "./ui";
import type { AppView } from "./use-app";

type Role = Exclude<ShownRole, "me">;
const PAYMENTS: [Dated, TextKey][] = [["staff", "namePayroll"], ["supplier", "nameSupplier"], ["customer", "priyaCustomer"]];
const BILLS = [["rent", "billRent"], ["emi", "priyaEmis"]] as const;

/** What a rider or a shop typed in, as the same answers Priya collects. */
export function readRoleForm(form: FormData, role: Role): { error: TextKey } | { given: Given } {
  const given: Given = { ...skipped(role), balance: amountIn(form, "balance") };
  if (!textIn(form, "balance") || Number.isNaN(given.balance)) return { error: role === "business" ? "errShopNeeds" : "errOwnNeeds" };
  const amounts = role === "business" ? PAYMENTS.map(([name]) => name) : (["week", "rent", "emi", ...SPENDING] as const);
  for (const name of ["minimum", ...amounts] as const) {
    if (name === "minimum" && !textIn(form, name)) continue;
    const amount = amountIn(form, name);
    if (!(amount >= 0)) return { error: "errOwnAmount" };
    given[name] = amount;
  }
  if (role === "delivery") return given.week ? { given } : { error: "errOwnNeeds" };
  for (const [name] of PAYMENTS) {
    if (!given[name]) continue;
    const day = amountIn(form, DAY_OF[name]);
    if (!isDay(day)) return { error: "errDay" };
    given[DAY_OF[name]] = day;
  }
  return { given };
}

/** Everything Priya asks a rider or a shop, on one page to type into. */
export function RoleForm({ view, role, start, top, onClose }: {
  view: AppView;
  role: Role;
  /** What they already told her. */
  start: Given;
  top?: ReactNode;
  onClose: () => void;
}) {
  const router = useRouter();
  const { t, app } = view;
  const language: Language = view.language;
  const [error, setError] = useState<TextKey | null>(null);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const wrong = unreadable(event.currentTarget);
    if (wrong) return setError(wrong);
    const read = readRoleForm(new FormData(event.currentTarget), role);
    if ("error" in read) return setError(read.error);
    const plan = planOf(role, read.given, language);
    if ("error" in plan) return setError(plan.error);
    replaceApp(ownApp(app, plan.core), t("ownDone"));
    onClose();
    router.push(PAGE_FOR[role]);
  };
  return (
    <Dialog onClose={onClose} label={t("own")} wide>
      <form onSubmit={submit} className="stack own-form" noValidate>
        <div className="stack">
          <h2 className="dialog-title">{t("own")}</h2>
          {top}
          <p className="muted">{t("ownIntro")}</p>
        </div>
        <Group title={t("moneyNow")} help={role === "delivery" ? t("priyaWeekHint") : undefined}>
          <div className="fields">
            {role === "delivery" && <Box name="week" label={t("filePayout")} value={start.week} />}
            <Box name="balance" label={t("ownBalance")} value={start.balance} />
            <Box name="minimum" label={t("minKeep")} value={start.minimum ?? minimumFor(role)} />
          </div>
        </Group>
        {role === "delivery" ? (
          <>
            <Group title={t("ownBillsTitle")}>
              <div className="fields">
                {BILLS.map(([name, label]) => <Box key={name} name={name} label={t(label)} value={start[name]} />)}
              </div>
            </Group>
            <Group title={t("everyday")} help={t("amountMonthly")}>
              <div className="fields">
                {SPENDING.map((name) => <Box key={name} name={name} label={spendingName(name, language)} value={start[name]} />)}
              </div>
            </Group>
          </>
        ) : (
          PAYMENTS.map(([name, label]) => (
            <Group key={name} title={t(label)}>
              <div className="fields">
                <Box name={name} label={t("amount")} value={start[name]} />
                <Box name={DAY_OF[name]} label={t("dayLabel")} value={start[DAY_OF[name]]} />
              </div>
            </Group>
          ))
        )}
        <div className="own-actions">
          <p className="error" role="alert">{error && t(error)}</p>
          <div className="row">
            <Button look="main" type="submit">{t("ownSave")}</Button>
            <Button onClick={onClose}>{t("cancel")}</Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
