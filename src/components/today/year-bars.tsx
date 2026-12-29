import { useMemo, useState, type CSSProperties } from "react";
import { formatMoney, formatShort } from "@/i18n";
import { checkDay } from "@/lib/money/dispatch";
import { isBelowMinimum, type Day } from "@/lib/money/forecast";
import { biggestPayment, lastKnownDay, monthlyLows } from "../app/plan";
import { Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import { dayName } from "./coming";

/** The most letters over a bar: in full on a wide screen, and shortened on a phone. */
const FULL = 9;
const SHORT = 4;

/**
 * The least in the bank in each month of the next year. Monthly lows are what "safe" is judged on, and they hide
 * the jump on every payday. The tightest month is explained until another one is picked.
 */
export function YearBars({ view, days, unsafe }: { view: AppView; days: Day[]; unsafe?: Day }) {
  const { app, state, t, date } = view;
  const last = lastKnownDay(app, state);
  // Months after the last known payment would only repeat its balance, as if salaries were never paid again.
  const end = last && unsafe && unsafe.date > last ? unsafe.date : last;
  const months = useMemo(() => monthlyLows(state, end ? days.filter((day) => day.date <= end) : days), [state, days, end]);
  const tightest = months.reduce((low, day, i) => (day.low < months[low].low ? i : low), 0);
  const [picked, setPicked] = useState<number | null>(null);
  const at = Math.min(picked ?? tightest, months.length - 1);
  const bottom = Math.min(0, ...months.map((day) => day.low));
  const top = Math.max(1, state.minimumBalance, ...months.map((day) => day.low));
  const place = (amount: number) => (100 * (top - amount)) / (top - bottom);
  const minimum = formatMoney(state.minimumBalance);
  const longest = (write: (amount: number) => string) => Math.max(...months.map((day) => write(Math.floor(day.low)).length));
  const isLow = (day: Day) => isBelowMinimum(day.low, state.minimumBalance);

  const about = (i: number) => {
    const { low, date: on } = months[i];
    const payment = biggestPayment(state, on);
    const values = { a: formatMoney(Math.floor(low)), d: dayName(view, on), m: date(on, { month: "long" }) };
    return [t(i === tightest ? "todayTightest" : "todayLeast", values), payment && t("todayGoesOut", { n: payment.name })].filter(Boolean).join(" ");
  };

  const title = unsafe
    ? t("tightestUnsafe", { m: minimum, d: dayName(view, unsafe.date) })
    : last
      ? t("leftOnDay", { d: dayName(view, last), a: formatMoney(Math.floor(checkDay(state, last).left)) })
      : t("todayAbove", { m: minimum });

  return (
    <section className="year-bars" aria-labelledby="year-bars">
      <h2 id="year-bars">{title}</h2>
      <p>{t("todayMonths")} <span className="year-tap">{t("todayTap")}</span></p>
      <p className="year-picked">{about(at)}</p>
      <div
        className="year-plot"
        data-full={longest(formatMoney) <= FULL || undefined}
        data-long={longest(formatShort) > SHORT || undefined}
        style={{ "--count": months.length, "--zero": `${place(0)}%`, "--floor": `${place(state.minimumBalance)}%` } as CSSProperties}
      >
        <div aria-hidden="true">
          {months.map((day, i) => {
            const from = place(Math.max(0, day.low));
            return (
              <span key={day.date} data-low={isLow(day) || undefined} data-picked={i === at || undefined}>
                <i style={{ top: `${from}%`, height: `${place(Math.min(0, day.low)) - from}%` }} />
                <b style={{ bottom: `${100 - from}%` }}>
                  <span>{formatMoney(Math.floor(day.low))}</span>
                  <span>{formatShort(Math.floor(day.low))}</span>
                </b>
                <small>{date(day.date, { month: "short" })}</small>
              </span>
            );
          })}
        </div>
        {/* One slider over all the months, so a finger doesn't have to hit a narrow bar. */}
        <input
          type="range"
          min={0}
          max={months.length - 1}
          value={at}
          aria-label={t("yearLow")}
          aria-valuetext={about(at)}
          onChange={(event) => setPicked(Number(event.target.value))}
        />
      </div>
      <p className="year-key">
        <span data-key="minimum">{t("minimumShort", { a: minimum })}</span>
        {months.some(isLow) && <span data-key="low"><Icon name="unsafe" size={18} /> {t("todayBelowKey")}</span>}
      </p>
    </section>
  );
}
