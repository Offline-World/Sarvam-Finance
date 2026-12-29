"use client";

import { useState, type CSSProperties } from "react";
import { formatMoney } from "@/i18n";
import { compareSlowWeek } from "@/lib/money/slow-week";
import type { MoneyState } from "@/lib/money/types";
import type { AppView } from "../app/use-app";
import { SignalMark } from "./signal-mark";

/** The same weeks twice: as usual, and with one small payout. Sliding along them reads out any day. */
export function SlowWeekPicture({ drop, payout, state, view: { t, date } }: { drop?: number; payout?: number; state: MoneyState; view: AppView }) {
  const week = compareSlowWeek(state, { drop, payout });
  const tightest = week?.slow.days.findIndex((day) => day.date === week.slow.tightest.date) ?? 0;
  const [picked, setPicked] = useState<number | null>(null);
  if (!week) return null;

  const { usual, slow } = week;
  const count = slow.days.length;
  const lows = [usual, slow].map(({ days }) => days.map(({ low }) => Math.round(low)));
  const bottom = Math.min(0, ...lows.flat());
  const top = Math.max(state.minimumBalance, ...lows.flat()) * 1.08;
  const x = (day: number) => (100 * day) / (count - 1);
  const y = (amount: number) => (100 * (top - amount)) / (top - bottom);
  const line = (amounts: number[]) => amounts.map((amount, day) => `${day ? "L" : "M"}${x(day)} ${y(amount)}`).join("");
  const at = picked ?? tightest;
  const now = date(slow.days[at].date, { day: "numeric", month: "long" });
  const series = [
    { name: t("picUsual"), payout: usual.payoutAmount, amount: lows[0][at], slow: false },
    { name: t("picSlow"), payout: slow.payoutAmount, amount: lows[1][at], slow: true },
  ];

  return (
    <figure className="picture">
      <div className="picture-legend" aria-hidden="true">
        {series.map(({ name, payout, slow }) => <span key={name} data-slow={slow || undefined}>{name}, +{formatMoney(payout)}</span>)}
      </div>
      <div className="picture-plot" style={{ "--minimum": `${y(state.minimumBalance)}%` } as CSSProperties}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <clipPath id="below-minimum"><rect x="0" y={y(state.minimumBalance)} width="100" height="100" /></clipPath>
          </defs>
          {/* How far, and for how long, the slow week is short. */}
          <path className="picture-short" clipPath="url(#below-minimum)" d={`${line(lows[1])}L100 0L0 0Z`} />
          <path className="picture-usual" d={line(lows[0])} />
          <path className="picture-slow" d={line(lows[1])} />
        </svg>
        <span className="picture-line" aria-hidden="true">{t("minimumShort", { a: formatMoney(state.minimumBalance) })}</span>
        {series.map(({ name, amount, slow }) => (
          <i key={name} className="picture-dot" data-slow={slow || undefined} style={{ left: `${x(at)}%`, top: `${y(amount)}%` }} aria-hidden="true" />
        ))}
        <input
          type="range" min={0} max={count - 1} value={at} aria-label={t("boardDate")}
          aria-valuetext={`${now}. ${series.map(({ name, amount }) => `${name} ${formatMoney(amount)}`).join(", ")}`}
          onChange={(event) => setPicked(event.target.valueAsNumber)}
        />
      </div>
      <div className="picture-days" aria-hidden="true">
        {series.map(({ name, amount }) => (
          <div key={name}>
            <p>{name} · {now}</p>
            <p className="picture-amount" data-low={amount < state.minimumBalance || undefined}>{formatMoney(amount)}</p>
          </div>
        ))}
      </div>
      <SignalMark safe={week.bufferNeeded <= 0} t={t} />
      {week.bufferNeeded > 0 && <p><strong>{t("picNeeds", { a: formatMoney(week.bufferNeeded) })}</strong></p>}
    </figure>
  );
}
