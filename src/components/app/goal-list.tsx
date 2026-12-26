"use client";

import { formatMoney } from "@/i18n";
import type { SavingForecast } from "@/lib/money/goals";
import { daysLater } from "@/lib/money/savings";
import type { MoneyState } from "@/lib/money/types";
import type { AppView } from "./use-app";

interface Props {
  view: AppView;
  /** Whose saved amounts to show. */
  state: MoneyState;
  saving: SavingForecast;
  /** Compare with these dates. Without it, each goal is compared with the date it's wanted by. */
  before?: SavingForecast;
  /** Side by side instead of stacked, where there's room. */
  wide?: boolean;
}

/** When the reserve and each goal arrive. */
export function GoalList({ view: { t, date }, state, saving, before, wide }: Props) {
  const change = (days: number | null) => {
    if (days === null) return "";
    if (days === 0) return t("noChange");
    return days > 0 ? t("later", { n: days }) : t("sooner", { n: -days });
  };
  const rows = [
    {
      id: "reserve",
      name: t("reserve"),
      ...state.reserve,
      on: saving.reserveFullOn,
      note: before ? change(daysLater(before.reserveFullOn, saving.reserveFullOn)) : t("fillsFirst"),
    },
    ...state.goals.map((goal, i) => {
      const { reachedOn } = saving.goals[i];
      const inTime = reachedOn !== null && reachedOn <= goal.wantedBy;
      return {
        id: goal.id,
        name: goal.name,
        target: goal.target,
        saved: goal.saved,
        on: reachedOn,
        note: before
          ? change(daysLater(before.goals.find(({ id }) => id === goal.id)!.reachedOn, reachedOn))
          : t(inTime ? "inTime" : "wanted", { d: date(goal.wantedBy) }),
      };
    }),
  ];
  return (
    <ul className={`goals ${wide ? "is-wide" : ""}`}>
      {rows.map((row) => (
        <li key={row.id}>
          <p>
            <b>{row.name}</b>
            <b>{date(row.on)}</b>
          </p>
          <p>
            <small>{t("of", { a: formatMoney(row.saved), b: formatMoney(row.target) })}</small>
            <small>{row.note}</small>
          </p>
          <span className="progress" aria-hidden="true">
            <i style={{ width: `${Math.min(100, (100 * row.saved) / Math.max(1, row.target))}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}
