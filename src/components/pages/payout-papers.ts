import type { PayoutField, PayoutStatementReading } from "@/documents/kinds/reading-types";
import { laterBy, samplePayoutStatement } from "@/documents/kinds/samples";
import { nameWithoutNumbers } from "@/documents/redact";
import { formatMoney, type TextKey } from "@/i18n";
import { daysBetween, type ISODate } from "@/lib/money/dates";
import { isWeek, payoutDue } from "@/lib/money/payout";
import { getApp, lastDay, newId, update, type AppState } from "../app/store";
import { readNumber } from "../app/ui";
import type { AppView } from "../app/use-app";

/** A weekly payout statement. It changes the plan only once it is "ready". */
export interface PayoutPaper {
  id: string;
  sample: boolean;
  kind: "payout";
  status: "needs_review" | "ready";
  /** Only what is on the paper, as the boxes hold it. */
  fields: Partial<Record<PayoutField, string>>;
  /** AI read these from the file. Otherwise the person typed them in. */
  read?: boolean;
  /** What the AI was least sure of. */
  unsure?: PayoutField[];
  /** The plan's payout this paper set, and what it was before, so it can be put back. */
  applied?: { paymentId: string; before: number };
}

type Words = Pick<AppView, "t" | "longDate">;

export const payoutFieldNames: Record<PayoutField, TextKey> = {
  platform: "payoutPlatform",
  weekStart: "payoutWeekStart",
  weekEnd: "payoutWeekEnd",
  grossEarnings: "payoutGross",
  incentives: "payoutIncentives",
  deductions: "payoutDeductions",
  netPayout: "payoutNet",
  payoutDate: "payoutDate",
};
export const payoutFields = Object.keys(payoutFieldNames) as PayoutField[];

export const isPayoutDate = (name: PayoutField) => name === "weekStart" || name === "weekEnd" || name === "payoutDate";
export const isPayoutAmount = (name: PayoutField) => name !== "platform" && !isPayoutDate(name);

/** A paper to check, with whatever could be read from it. */
export function payoutPaper(reading?: PayoutStatementReading): PayoutPaper {
  return {
    id: newId(),
    sample: false,
    kind: "payout",
    status: "needs_review",
    fields: Object.fromEntries(
      payoutFields.flatMap((name) => (reading?.[name] == null ? [] : [[name, String(reading[name])]])),
    ),
    read: reading !== undefined,
    unsure: reading?.unsure,
  };
}

/** For the week of the next payout in the plan, so it can change it. */
export function samplePayoutPaper(): PayoutPaper {
  const { dated = [], today } = getApp().core;
  const next = dated.filter(({ direction, date }) => direction === "in" && date > today).map(({ date }) => date).sort()[0];
  const paper = samplePayoutStatement();
  return { ...payoutPaper(next ? laterBy(daysBetween(paper.payoutDate!, next), paper) : paper), sample: true, read: false };
}

/** What is in the boxes now. An amount that isn't a number is kept as typed, so it can be refused. */
export function typedPayout(form: FormData): PayoutPaper["fields"] {
  return Object.fromEntries(
    payoutFields.flatMap((name) => {
      const text = String(form.get(name) ?? "").trim();
      if (!text) return [];
      const amount = isPayoutAmount(name) ? readNumber(text) : NaN;
      return [[name, Number.isFinite(amount) ? String(amount) : text]];
    }),
  );
}

/** What can be saved from the boxes, or what is wrong with them. */
export function readPayoutForm(form: FormData): Pick<PayoutPaper, "fields"> | TextKey {
  const fields = typedPayout(form);
  if (payoutFields.some((name) => isPayoutAmount(name) && fields[name] !== undefined && !(Number(fields[name]) >= 0)))
    return "payoutErrNumbers";
  if (fields.platform && !nameWithoutNumbers(fields.platform)) return "payoutErrPlatform";
  const { weekStart, weekEnd, netPayout, payoutDate } = fields;
  if (!weekStart || !weekEnd || !netPayout) return "payoutErrNeeds";
  if (!isWeek(weekStart, weekEnd)) return "payoutErrWeek";
  if (payoutDate && payoutDate < weekStart) return "payoutErrPaidOn";
  return { fields };
}

/** Named by its week, never by its file, whose name can hold a phone or vehicle number. */
export function payoutTitle({ fields, sample }: PayoutPaper, { t, longDate }: Words): string {
  const { weekStart, weekEnd } = fields;
  const week = weekStart && weekEnd ? t("payoutWeekSpan", { a: longDate(weekStart), b: longDate(weekEnd) }) : t("filePayout");
  return sample ? t("bizSampleTitle", { p: week }) : week;
}

export type PayoutOutcome =
  | { kind: "change"; paymentId: string; date: ISODate; from: number; to: number }
  /** Another confirmed statement already covers this week or this payout. */
  | { kind: "taken" }
  /** The money is already in the balance. */
  | { kind: "over" }
  /** No payout in the plan is due that week. */
  | { kind: "none" }
  | { kind: "incomplete" };

/** What confirming these values would do to the plan. */
export function payoutOutcome(app: AppState, id: string, fields: PayoutPaper["fields"]): PayoutOutcome {
  const { weekStart, weekEnd, netPayout, payoutDate } = fields;
  if (!weekStart || !weekEnd || !netPayout || !(Number(netPayout) >= 0) || !isWeek(weekStart, weekEnd))
    return { kind: "incomplete" };
  if (payoutDate && payoutDate < weekStart) return { kind: "incomplete" };
  const others = app.payouts.filter((paper) => paper.id !== id && paper.status === "ready");
  if (others.some(({ fields: other }) => other.weekStart! <= weekEnd && weekStart <= other.weekEnd!))
    return { kind: "taken" };
  const due = payoutDue(app.core.dated ?? [], { start: weekStart, end: weekEnd, paidOn: payoutDate }, lastDay(app));
  if (due.kind !== "due") return { kind: due.kind === "paid" ? "over" : "none" };
  const { id: paymentId, date, amount } = due.payment;
  if (others.some(({ applied }) => applied?.paymentId === paymentId)) return { kind: "taken" };
  return { kind: "change", paymentId, date, from: amount, to: Number(netPayout) };
}

/** What a confirmed statement does for the plan now. */
export function payoutResult(app: AppState, { id, fields, applied }: PayoutPaper, { t, longDate }: Words): string {
  if (applied) {
    const payment = app.core.dated?.find((item) => item.id === applied.paymentId);
    return payment && payment.amount === Number(fields.netPayout)
      ? t("payoutUsed", { a: formatMoney(payment.amount), d: longDate(payment.date) })
      : t("payoutNotUsed");
  }
  const { kind } = payoutOutcome(app, id, fields);
  if (kind === "over") return `${t("payoutWeekOver")} ${t("payoutPaperKept")}`;
  if (kind === "none") return `${t("payoutNoMatch")} ${t("payoutPaperKept")}`;
  return t("payoutNotUsed");
}

/**
 * Takes back what a statement did to the plan, and says which payout went back to what.
 * An amount changed since then is left alone.
 */
function revert(draft: AppState, paper: PayoutPaper): { date: ISODate; amount: number } | undefined {
  const { applied } = paper;
  if (!applied) return;
  delete paper.applied;
  const payment = draft.core.dated?.find((item) => item.id === applied.paymentId);
  if (!payment || payment.amount !== Number(paper.fields.netPayout) || payment.amount === applied.before) return;
  payment.amount = applied.before;
  return { date: payment.date, amount: payment.amount };
}

/** Paper and plan change together, so one Undo brings both back. */
function changePaper(id: string, change: (draft: AppState, paper: PayoutPaper) => string | undefined) {
  const after = structuredClone(getApp());
  const paper = after.payouts.find((item) => item.id === id);
  if (!paper) return;
  const message = change(after, paper);
  update((draft) => void Object.assign(draft, after), message);
}

/** From here on the paper counts: the payout due that week, and no other, takes its net payout. */
export function confirmPayout(id: string, fields: PayoutPaper["fields"], words: Words) {
  changePaper(id, (draft, paper) => {
    revert(draft, paper);
    const outcome = payoutOutcome(draft, id, fields);
    if (outcome.kind === "incomplete" || outcome.kind === "taken")
      throw new Error(`This payout statement can't be confirmed: ${outcome.kind}`);
    Object.assign(paper, { fields, status: "ready", unsure: undefined });
    if (outcome.kind === "change") {
      draft.core.dated!.find((item) => item.id === outcome.paymentId)!.amount = outcome.to;
      paper.applied = { paymentId: outcome.paymentId, before: outcome.from };
    }
    return payoutResult(draft, paper, words);
  });
}

const sentBack = (key: "payoutBack" | "payoutDeletedBack", back: { date: ISODate; amount: number }, { t, longDate }: Words) =>
  t(key, { d: longDate(back.date), a: formatMoney(back.amount) });

/** Back to checking. Its numbers may be wrong, so the plan stops using them until it is confirmed again. */
export function changePayout(id: string, words: Words) {
  changePaper(id, (draft, paper) => {
    const back = revert(draft, paper);
    paper.status = "needs_review";
    return back && sentBack("payoutBack", back, words);
  });
}

export function deletePayout(id: string, words: Words) {
  changePaper(id, (draft, paper) => {
    const back = revert(draft, paper);
    draft.payouts = draft.payouts.filter((item) => item !== paper);
    return back ? sentBack("payoutDeletedBack", back, words) : words.t("paperDeleted");
  });
}
