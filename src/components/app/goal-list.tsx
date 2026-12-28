"use client";

import Link from "next/link";
import { formatMoney } from "@/i18n";
import { forecast, isSafe } from "@/lib/money/forecast";
import type { SavingForecast } from "@/lib/money/goals";
import { daysLater } from "@/lib/money/savings";
import type { MoneyState } from "@/lib/money/types";
import { Icon } from "./ui";
import type { AppView } from "./use-app";

interface Props {
  view: Pick<AppView, "t" | "date">;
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
      late: null as string | null,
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
          : inTime
            ? t("inTime", { d: date(goal.wantedBy) })
            : null,
        late: inTime ? null : t("lateFor", { d: date(goal.wantedBy) }),
      };
    }),
  ];
  // A reserve with no target isn't something to wait for.
  const shown = state.reserve.target > 0 ? rows : rows.slice(1);
  if (shown.length === 0)
    return (
      <p className="muted">
        {t("noGoals")} <Link href="/plan">{t("addGoal")}</Link>
      </p>
    );
  // Money that isn't there can't fill a goal.
  const holds = isSafe(state, forecast(state));
  return (
    <>
    {!holds && (
      <p className="late goals-unsafe">
        <Icon name="unsafe" size={18} /> {t("goalsUnsafe")}
      </p>
    )}
    <ul className={`goals ${wide ? "is-wide" : ""}`}>
      {shown.map((row) => (
        <li key={row.id}>
          <p>
            <b>{row.name}</b>
            <b>{date(row.on)}</b>
          </p>
          <p>
            <small>{t("of", { a: formatMoney(row.saved), b: formatMoney(row.target) })}</small>
            {row.note && <small>{row.note}</small>}
            {row.late && (
              <small className="late">
                <Icon name="unsafe" size={15} /> {row.late}
              </small>
            )}
          </p>
          <span className="progress" aria-hidden="true">
            <i style={{ width: `${Math.min(100, (100 * row.saved) / Math.max(1, row.target))}%` }} />
          </span>
        </li>
      ))}
    </ul>
    </>
  );
}
