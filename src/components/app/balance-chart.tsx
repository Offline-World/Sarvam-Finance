"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { formatMoney } from "@/i18n";
import type { Day } from "@/lib/money/forecast";
import type { MoneyState } from "@/lib/money/types";
import ActivityRibbon from "../reactbits/ActivityRibbon";
import { biggestPayment, monthlyLows } from "./plan";
import type { AppView } from "./use-app";

interface Props {
  view: Pick<AppView, "t" | "date">;
  state: MoneyState;
  days: Day[];
  height?: number;
  /** Share one scale between charts the person is comparing. */
  domain?: { low: number; high: number };
  /** Name what is paid on the lowest day. Only right when `days` hold nothing beyond the plan's own items. */
  namePayment?: boolean;
}

/**
 * The tightest balance of each month for the next year, across the full width of the page.
 * Monthly lows are what "safe" is judged on, and they hide the jump on every payday. Starts on the lowest.
 */
export function BalanceChart({ view: { t, date }, state, days, height = 260, domain, namePayment }: Props) {
  const months = useMemo(() => monthlyLows(state, days), [state, days]);
  const lowest = months.reduce((low, day, i) => (day.low < months[low].low ? i : low), 0);
  const data = useMemo(
    () =>
      months.map((day, i) => {
        const label = date(day.date, { day: "numeric", month: "short" });
        // Only the lowest point is explained, so the graph stays calm.
        const paid = namePayment && i === lowest ? biggestPayment(state, day.date) : undefined;
        return {
          label: paid ? `${label} · ${paid.name}` : label,
          short: date(day.date, { month: "short" }),
          value: Math.floor(day.low),
        };
      }),
    [months, date, state, namePayment, lowest],
  );
  const [picked, setPicked] = useState<{ months: Day[]; index: number } | null>(null);
  const index = picked?.months === months ? picked.index : lowest;
  const low = domain?.low ?? Math.min(0, ...data.map((point) => point.value));
  const high = domain?.high ?? Math.max(1, state.minimumBalance, ...data.map((point) => point.value));
  const minimumAt = (high - state.minimumBalance) / (high - low);
  const line = minimumAt * height;
  const point = ((high - (data[index]?.value ?? high)) / (high - low)) * height;
  // The picked amount sits 22 to 46 px above its dot. If the minimum's line would run through it, it goes above the line.
  const lift = line > point - 50 && line < point - 18 ? line - 30 - (point - 46) : 0;
  // Near the line, the minimum's name takes the half of the chart the picked month isn't in.
  const right = Math.abs(line - point) < 90 && index < (data.length - 1) / 2;

  return (
    <div className="year" style={{ "--minimum": minimumAt, "--plot": `${height}px`, "--lift": `${lift}px` } as CSSProperties}>
      <ActivityRibbon
        data={data}
        label={t("yearLow")}
        unit=""
        index={index}
        onIndexChange={(next) => setPicked({ months, index: next })}
        formatValue={formatMoney}
        color="var(--accent)"
        height={height}
        width={10_000}
        domain={{ low, high }}
        guide={state.minimumBalance}
        showDelta={false}
        showGrid={false}
        showRange={false}
        fill
      />
      {/* A minimum near the bottom is named above its line, so it never lands on the month names. */}
      <p className="year-minimum" data-above={height - line < 30 || undefined} data-right={right || undefined}>
        {t("minimumShort", { a: formatMoney(state.minimumBalance) })}
      </p>
    </div>
  );
}
