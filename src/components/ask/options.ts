import { formatMoney, type TextKey, type Values } from "@/i18n";
import { forecast, type Day } from "@/lib/money/forecast";
import { forecastSaving, type SavingForecast } from "@/lib/money/goals";
import { comparePurchase, type PurchaseOption, type PurchaseRequest, type Purpose } from "@/lib/money/purchase";
import type { MoneyState } from "@/lib/money/types";
import { monthlyLows } from "../app/plan";
import type { AppView } from "../app/use-app";

export interface PurchaseCard extends PurchaseOption {
  days: Day[];
  saving: SavingForecast;
  /** The plan after buying. A goal whose money is used for the purchase is gone. */
  after: MoneyState;
  purpose?: Purpose;
}

type Worded = "yesToday" | "buyOn" | "ifToday" | "ifOn" | "ifCuts" | "payNow" | "wait" | "onDate" | "withCuts";
/** "Buy it on 2 March" for a phone, and "Go on 2 March" for a trip. */
export function worded(t: AppView["t"], key: Worded, { purpose = "buy" }: { purpose?: Purpose }, values?: Values): string {
  const found: TextKey = purpose === "buy" ? key : `${key}_${purpose}`;
  return t(found, values);
}

export function purchaseCards(state: MoneyState, request: PurchaseRequest): PurchaseCard[] {
  const after = request.goalId
    ? { ...state, goals: state.goals.filter((goal) => goal.id !== request.goalId) }
    : state;
  return comparePurchase(state, request).map((option) => {
    const { cashPayments, pausedMonths, cuts } = option;
    return {
      ...option,
      purpose: request.purpose,
      after,
      days: forecast(after, { payments: cashPayments, pausedMonths, cuts }),
      saving: forecastSaving(after, { pausedMonths }),
    };
  });
}

/** One scale for every option. It always includes zero and the minimum, so an unsafe plan looks unsafe. */
export function sharedDomain(state: MoneyState, cards: PurchaseCard[]) {
  const lows = cards.flatMap((card) => monthlyLows(state, card.days).map((day) => day.low));
  return { low: Math.min(0, ...lows), high: Math.max(1, state.minimumBalance, ...lows) };
}

export function optionName(card: PurchaseCard, state: MoneyState, { t, date }: Pick<AppView, "t" | "date">): string {
  const first = card.payments[0].date;
  const year = first.slice(0, 4) === state.today.slice(0, 4) ? undefined : "numeric";
  const d = date(first, { day: "numeric", month: "short", year });
  if (card.kind === "cheaper") return first === state.today ? t("cheaperNow") : t("cheaperOn", { d });
  if (card.kind === "emi") return t("emi", { d });
  // Waiting and saving up are both only a later day.
  return worded(t, card.kind === "saveUp" ? "wait" : card.kind, card, { d });
}

/** "If you wait until 2 October 2027": one way to pay, as the start of what it leads to. */
export function ifTitle(card: PurchaseCard, state: MoneyState, { t, longDate }: Pick<AppView, "t" | "longDate">): string {
  const first = card.payments[0].date;
  const d = longDate(first);
  switch (card.kind) {
    case "payNow":
      return worded(t, "ifToday", card);
    case "onDate":
      return worded(t, "ifOn", card, { d });
    case "emi":
      return t("ifEmi", { d });
    case "cheaper":
      return first === state.today ? t("ifCheaperNow") : t("ifCheaperOn", { d });
    case "withCuts":
      return worded(t, "ifCuts", card);
    default:
      return t("ifWait", { d });
  }
}

/** What a safe way asks of the goals, or that it asks nothing. Without goals there is nothing to say. */
export function effectOnGoals(card: PurchaseCard, { t }: Pick<AppView, "t">): string | undefined {
  if (card.pausedMonths > 0) return t("goalsPause", { n: card.pausedMonths });
  if (card.goalMoneyUsed > 0) return t("goalMoneyUsed", { p: formatMoney(card.goalMoneyUsed) });
  return card.goalDelays.length > 0 && card.goalDelays.every(({ days }) => days === 0) ? t("goalsKeep") : undefined;
}

export function optionDetail(card: PurchaseCard, price: number, view: Pick<AppView, "t" | "longDate">): string {
  const { t } = view;
  if (!card.safe) return t("falls");
  const pause = card.pausedMonths > 0 ? t("pause", { n: card.pausedMonths }) : "";
  let detail = pause || t("keep");
  if (card.kind === "emi") {
    const values = {
      a: formatMoney(card.payments.at(-1)!.amount),
      n: card.payments.length,
      x: formatMoney(card.totalCost - price),
    };
    detail = [t(card.totalCost > price ? "costs" : "costs0", values), pause].filter(Boolean).join(". ");
  } else if (card.cuts.length > 0) {
    detail = t("cut", { x: card.cuts.map((cut) => cut.name.toLowerCase()).join(", ") });
  }
  return card.laterWarning ? `${detail}. ${optionReason(card, view)}` : detail;
}

export function optionReason(card: PurchaseCard, { t, longDate }: Pick<AppView, "t" | "longDate">): string {
  if (!card.safe)
    return t(card.kind === "onDate" ? "why_noOn" : "why_no", {
      p: formatMoney(card.payments[0].amount),
      o: longDate(card.payments[0].date),
      l: formatMoney(card.lowest.amount),
      d: longDate(card.lowest.date),
    });
  const why = card.pausedMonths > 0 ? t("why_noPause", { n: card.pausedMonths }) : t("why_yes");
  if (!card.laterWarning) return why;
  const { amount, date } = card.laterWarning;
  return t("why_later", { s: longDate(card.safeThrough), l: formatMoney(amount), d: longDate(date) });
}

/** The headline and the reason under it. */
export function purchaseVerdict(
  state: MoneyState,
  cards: PurchaseCard[],
  view: Pick<AppView, "t" | "longDate">,
): [string, string] {
  const { t, longDate } = view;
  const best = cards[0];
  if (!best) return [t("noSafe"), t("noOptions")];
  if (!best.safe) return [t("noSafe"), t("why_none")];

  const buyOn = worded(t, "buyOn", best, { d: longDate(best.payments[0].date) });
  const unsafeToday = cards.find((card) => card.kind === "payNow" && !card.safe);
  const because = (...reasons: string[]) =>
    [unsafeToday && optionReason(unsafeToday, view), ...reasons].filter(Boolean).join(" ");
  switch (best.kind) {
    case "payNow":
      return [worded(t, "yesToday", best), optionReason(best, view)];
    case "emi":
      return [t("onEmi"), because(optionReason(best, view))];
    case "withCuts":
      return [t("cutBack"), because(optionReason(best, view))];
    case "cheaper": {
      const today = best.payments[0].date === state.today;
      const reason = today || best.laterWarning ? optionReason(best, view) : "";
      return [t("cheaper"), because(today ? "" : buyOn, reason)];
    }
    default:
      return [`${t("notToday")} ${buyOn}`, because(best.pausedMonths > 0 || best.laterWarning ? optionReason(best, view) : "")];
  }
}
