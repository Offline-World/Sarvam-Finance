import type { PayoutField, PayoutStatementReading } from "@/documents/kinds/reading-types";
import { nameWithoutNumbers } from "@/documents/redact";
import type { TextKey } from "@/i18n";
import { isWeek } from "@/lib/money/payout";
import { newId, update } from "../app/store";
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
}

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
export function payoutTitle({ fields }: PayoutPaper, { t, longDate }: Pick<AppView, "t" | "longDate">): string {
  const { weekStart, weekEnd } = fields;
  return weekStart && weekEnd ? t("payoutWeekSpan", { a: longDate(weekStart), b: longDate(weekEnd) }) : t("filePayout");
}

function changePaper(id: string, change: (paper: PayoutPaper) => void) {
  update((draft) => {
    const paper = draft.payouts.find((item) => item.id === id);
    if (paper) change(paper);
  });
}

/** From here on the paper counts. */
export function confirmPayout(id: string, fields: PayoutPaper["fields"]) {
  changePaper(id, (paper) => Object.assign(paper, { fields, status: "ready", unsure: undefined }));
}

/** Back to checking. */
export function changePayout(id: string) {
  changePaper(id, (paper) => {
    paper.status = "needs_review";
  });
}
