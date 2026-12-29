import type { CSSProperties } from "react";
import { formatMoney } from "@/i18n";
import type { ISODate } from "@/lib/money/dates";
import { lowestPoint, type Day } from "@/lib/money/forecast";
import type { MoneyState } from "@/lib/money/types";
import { nextYear } from "../app/plan";
import type { AppView } from "../app/use-app";

export interface DailyLine {
  name: string;
  safe: boolean;
  days: Day[];
  /** Marked with a dot. */
  paidOn?: ISODate;
  /** The plan with nothing changed, drawn quietly behind the rest. */
  planned?: boolean;
}

/** The balance on every day of the next year, for each way things can go, on one scale. The last line is drawn on top. */
export function DailyBalance({ view: { t, date, longDate }, state, lines }: { view: AppView; state: MoneyState; lines: DailyLine[] }) {
  const drawn = lines.map((line, i) => ({
    ...line,
    days: nextYear(state, line.days),
    // Two lines of one colour are told apart by dashes.
    look: { "data-safe": line.safe || undefined, "data-planned": line.planned, "data-again": (!line.planned && lines.slice(0, i).some((other) => !other.planned && other.safe === line.safe)) || undefined },
  }));
  const amounts = drawn.flatMap(({ days }) => days.flatMap(({ low, balance }) => [low, balance]));
  const bottom = Math.min(0, ...amounts);
  const top = Math.max(1, state.minimumBalance, ...amounts) * 1.04;
  const { days } = drawn[0];
  const x = (day: number) => (100 * day) / (days.length - 1);
  const y = (amount: number) => (100 * (top - amount)) / (top - bottom);
  // A payday goes straight up: first the day's lowest, then what the day ends with.
  const path = (line: Day[]) => line.map(({ low, balance }, day) => `${day ? "L" : "M"}${x(day).toFixed(2)} ${y(low).toFixed(2)}V${y(balance).toFixed(2)}`).join("");
  const months = days.flatMap((day, at) => (day.date.endsWith("-01") ? [{ at, name: date(day.date, { month: "short" }) }] : []));
  const summary = drawn.map(({ name, days }) => {
    const lowest = lowestPoint(days);
    return `${name}: ${t("amountOn", { a: formatMoney(Math.floor(lowest.low)), d: longDate(lowest.date) })}`;
  });
  return (
    <figure className="daily">
      <div className="daily-legend">
        {drawn.map(({ name, look }) => <span key={name} {...look}>{name}</span>)}
        <span className="daily-minimum">{t("minimumShort", { a: formatMoney(state.minimumBalance) })}</span>
      </div>
      <div className="daily-plot" role="img" aria-label={`${t("dailyBalance")}. ${summary.join(". ")}`}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path className="daily-zero" d={`M0 ${y(0)}H100`} />
          <path className="daily-floor" d={`M0 ${y(state.minimumBalance)}H100`} />
          {drawn.map(({ name, look, days }) => <path key={name} {...look} d={path(days)} />)}
        </svg>
        {drawn.map(({ name, safe, days, paidOn }) => {
          const at = days.findIndex((day) => day.date === paidOn);
          return at >= 0 && <i key={name} data-safe={safe || undefined} style={{ left: `${x(at)}%`, top: `${y(days[at].balance)}%` } as CSSProperties} />;
        })}
        <div className="daily-months">
          {months.map(({ at, name }) => <span key={at} style={{ left: `${x(at)}%` }}>{name}</span>)}
        </div>
      </div>
    </figure>
  );
}
