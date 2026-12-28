import { formatDate, formatMoney, translate, type Language } from "@/i18n";
import { checkDay, withDated } from "@/lib/money/dispatch";
import { forecast, lowestPoint } from "@/lib/money/forecast";
import { forecastSaving } from "@/lib/money/goals";
import { DAYS_PER_MONTH } from "@/lib/money/savings";
import type { Dated, MoneyState } from "@/lib/money/types";
import { goalsSooner, savingChoices } from "../app/plan";
import type { AppState } from "../app/store";
import type { SpokenRequest } from "../priya/readback";
import { isSavingItem, type SavingItem } from "../priya/spoken-request";

export interface PitchFact {
  name: string;
  value: string;
  note?: string;
}
export interface Pitch {
  /** What Priya says, as numbers only. */
  request: SpokenRequest;
  /** The same in large figures. */
  facts: PitchFact[];
}

/** A discount a shop can ask for without it being a joke. */
export const USUAL_DISCOUNT = 5;

/** What a shop's payments leave after the last of them, and the ones that could cost less. */
export function shopPayments(state: MoneyState) {
  const coming = (state.dated ?? []).filter(({ date }) => date > state.today).sort((a, b) => a.date.localeCompare(b.date));
  const out = coming.filter(({ direction }) => direction === "out");
  return {
    /** The largest one that isn't people's pay. Nobody is told to save on salaries. */
    supplier: out.filter(({ id }) => id !== "payroll").sort((a, b) => b.amount - a.amount)[0] as Dated | undefined,
    lastDay: out.at(-1)?.date,
    owed: coming.find(({ direction }) => direction === "in"),
  };
}

/** What someone could save, worked out by the money engine, for Priya to say. */
export function pitchFor(app: AppState, state: MoneyState, language: Language): Pitch {
  if (app.role === "business") return supplierPitch(state, language) ?? nothing(language);
  return cutsPitch(app, state, language) ?? spendingPitch(state, language) ?? nothing(language);
}

const nothing = (language: Language): Pitch => ({ request: { kind: "nothing", language }, facts: [] });

function cutsPitch(app: AppState, state: MoneyState, language: Language): Pitch | null {
  const t = (...rest: Tail) => translate(language, ...rest);
  const { recommended, ideas } = savingChoices(app, state, new Set());
  const added = Math.round(app.kept.reduce((sum, cut) => sum + cut.savedPerMonth, 0));
  if (recommended.length + ideas.length === 0 && added === 0) return null;
  const { kept, total: exact } = savingChoices(app, state, new Set([...recommended, ...ideas].map(({ id }) => id)));
  const total = Math.round(exact);
  const [top] = [...kept].sort((a, b) => b.savedPerMonth - a.savedPerMonth);
  const sooner = total > 0
    ? goalsSooner(forecastSaving(state), forecastSaving(state, { monthlySaving: Math.floor(state.monthlySaving + exact) }))
    : null;
  return {
    request: {
      kind: "cuts", language, total, added, sooner,
      item: top && isSavingItem(top.itemId) ? top.itemId : null,
      top: Math.round(top?.savedPerMonth ?? 0),
    },
    facts: total === 0 ? [{ name: t("addedToPlan"), value: formatMoney(added), note: t("aMonth") }] : [
      { name: t("saveCould"), value: formatMoney(total), note: t("aMonth") },
      ...(top ? [{ name: t("factBiggest"), value: formatMoney(top.savedPerMonth), note: top.name }] : []),
      ...(sooner ? [{
        name: t("factGoals"),
        value: sooner[0] === sooner[1] ? t("factDays", { n: sooner[0] }) : t("factDaysRange", { n: sooner[0], m: sooner[1] }),
      }] : []),
    ],
  };
}

/** Nothing is marked as something to cut, so she starts from the largest everyday cost. */
function spendingPitch(state: MoneyState, language: Language): Pitch | null {
  const t = (...rest: Tail) => translate(language, ...rest);
  const [habit] = state.habits.filter(({ id, perDay }) => isSavingItem(id) && perDay > 0).sort((a, b) => b.perDay - a.perDay);
  if (!habit) return null;
  const amount = Math.round(habit.perDay * DAYS_PER_MONTH);
  const keeps = Math.round(amount / 10);
  const less = { ...state, habits: state.habits.map((one) => (one === habit ? { ...one, perDay: one.perDay * 0.9 } : one)) };
  const before = Math.round(lowestPoint(forecast(state)).low);
  const low = Math.round(lowestPoint(forecast(less)).low);
  return {
    request: { kind: "spending", language, item: habit.id as SavingItem, amount, keeps, low, before },
    facts: [
      { name: habit.name, value: formatMoney(amount), note: t("aMonth") },
      { name: t("factKeep"), value: formatMoney(keeps), note: t("aMonth") },
      { name: t("factLowest"), value: `${formatMoney(before)} → ${formatMoney(low)}` },
    ],
  };
}

function supplierPitch(state: MoneyState, language: Language): Pitch | null {
  const t = (...rest: Tail) => translate(language, ...rest);
  const { supplier, lastDay } = shopPayments(state);
  if (!supplier || !lastDay || !isSavingItem(supplier.id)) return null;
  const keeps = Math.round((supplier.amount * USUAL_DISCOUNT) / 100);
  const before = checkDay(state, lastDay).left;
  const after = checkDay(withDated(state, supplier.id, { amount: supplier.amount - keeps }), lastDay);
  return {
    request: {
      kind: "supplier", language, item: supplier.id, amount: supplier.amount, percent: USUAL_DISCOUNT, keeps,
      on: lastDay, left: after.left, before, short: after.short,
    },
    facts: [
      { name: supplier.name, value: formatMoney(supplier.amount) },
      { name: t("factKeep"), value: formatMoney(keeps), note: `${USUAL_DISCOUNT}%` },
      { name: t("factLeft", { d: formatDate(lastDay, language, { day: "numeric", month: "long" }) }), value: `${formatMoney(before)} → ${formatMoney(after.left)}` },
    ],
  };
}

type Tail = Parameters<typeof translate> extends [Language, ...infer Rest] ? Rest : never;
