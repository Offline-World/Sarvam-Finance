import type { PayoutField } from "@/documents/kinds/reading-types";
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

/** Named by its week, never by its file, whose name can hold a phone or vehicle number. */
export function payoutTitle({ fields }: PayoutPaper, { t, longDate }: Pick<AppView, "t" | "longDate">): string {
  const { weekStart, weekEnd } = fields;
  return weekStart && weekEnd ? t("payoutWeekSpan", { a: longDate(weekStart), b: longDate(weekEnd) }) : t("filePayout");
}
