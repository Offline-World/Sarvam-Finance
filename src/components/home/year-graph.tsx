"use client";

import { animate, motion, useInView, useMotionValue, useTransform, type MotionValue } from "motion/react";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { formatDate, formatMoney, formatShort, type Language } from "@/i18n";
import { daysBetween } from "@/lib/money/dates";
import { forecastSaving } from "@/lib/money/goals";
import type { AppView } from "../app/use-app";
import { PHONE_PRICE } from "./board-rows";
import { dateOf, HIM, LAST, lowestDay, YEARS, type Choice } from "./his-year";
import "./year-graph.css";

/** With a real minus sign, which a hyphen in front of large figures doesn't look like. */
export const signed = (amount: number) => formatMoney(amount).replace("-", "−");

/** How far a balance is from his minimum, in words. */
export const below = (t: AppView["t"], left: number) => {
  const spare = left - HIM.minimumBalance;
  return t(spare < 0 ? "trainBelow" : "trainAbove", { a: formatMoney(Math.abs(spare)) });
};

const STEP = 25_000;
const every = [...YEARS.buys.lows, ...YEARS.waits.lows];
/** Both years share one scale, so switching between them moves the line and nothing else. */
const TOP = Math.max(...every) * 1.04;
const BOTTOM = Math.min(...every) * 1.04;
const TICKS = Array.from({ length: Math.floor(TOP / STEP) + 1 }, (_, i) => i * STEP);
/** How far down the graph an amount is, in hundredths of its height. */
const down = (amount: number) => ((TOP - amount) / (TOP - BOTTOM)) * 100;
const MINIMUM = down(HIM.minimumBalance);

const reserveFull = forecastSaving(HIM).reserveFullOn;
const RESERVE_DAY = reserveFull && daysBetween(HIM.today, reserveFull) <= LAST ? daysBetween(HIM.today, reserveFull) : null;

/** The graph draws itself once a visit. Coming back to the page shows it already done. */
let drawn = false;

/** The place of something at one day: `--at` along the graph, and `--down` it. */
const spot = (day: number, amount?: MotionValue<string>) => ({ "--at": day / LAST, ...(amount && { "--down": amount }) }) as CSSProperties;

interface Props {
  t: AppView["t"];
  language: Language;
  day: number;
  choice: Choice;
}

/** What he has on every day of the year, right under the line, so each day is below the place where the train's nose stands on it. */
export function YearGraph({ t, language, day, choice }: Props) {
  const plot = useRef<HTMLDivElement>(null);
  const clip = useId();
  const seen = useInView(plot, { once: true, amount: 0.3 });
  const [before] = useState(drawn);
  useEffect(() => {
    if (seen) drawn = true;
  }, [seen]);

  // 0 is the year in which he buys on 2 January, 1 the one in which he waits. In between, every day is on its way.
  const goal = choice === "waits" ? 1 : 0;
  const mix = useMotionValue(goal);
  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const run = animate(mix, goal, still ? { duration: 0 } : { duration: 0.7, ease: [0.3, 0, 0.1, 1] });
    return () => run.stop();
  }, [mix, goal]);
  const level = (on: number, part: number) => down(YEARS.buys.lows[on] + (YEARS.waits.lows[on] - YEARS.buys.lows[on]) * part);
  const curve = useTransform(mix, (part) => `M${YEARS.buys.lows.map((_, on) => `${on},${level(on, part).toFixed(2)}`).join("L")}`);
  const area = useTransform(curve, (path) => `M0,${MINIMUM}L${path.slice(1)}L${LAST},${MINIMUM}Z`);
  const markerAt = useTransform(mix, (part) => `${level(day, part)}%`);

  const { phoneOn, lows } = YEARS[choice];
  const phoneDay = daysBetween(HIM.today, phoneOn);
  const lowest = lowestDay(lows);
  const phoneAt = useTransform(mix, (part) => `${level(phoneDay, part)}%`);
  const lowestAt = useTransform(mix, (part) => `${level(lowest, part)}%`);
  const reserveAt = useTransform(mix, (part) => `${level(RESERVE_DAY ?? 0, part)}%`);
  const note = (name: string, on: number, at: MotionValue<string>, words: ReactNode) => (
    <motion.div key={name + on} className="year-note" data-note={name} style={spot(on, at)}><i /><span>{words}</span></motion.div>
  );

  return (
    <div ref={plot} className="year-graph" data-choice={choice} data-seen={seen || before || undefined} style={{ "--minimum": `${MINIMUM}%` } as CSSProperties}>
      <div className="year-plot">
        {TICKS.map((amount) => <p key={amount} className="year-tick" style={{ top: `${down(amount)}%` }}>₹{formatShort(amount)}</p>)}
        <svg viewBox={`0 0 ${LAST} 100`} preserveAspectRatio="none">
          <clipPath id={`${clip}over`}><rect width={LAST} height={MINIMUM} /></clipPath>
          <clipPath id={`${clip}under`}><rect y={MINIMUM} width={LAST} height={100 - MINIMUM} /></clipPath>
          {(["over", "under"] as const).map((side) => (
            <g key={side} className={`year-${side}`} clipPath={`url(#${clip}${side})`}>
              <motion.path className="year-area" d={area} />
              <motion.path className="year-curve" d={curve} />
            </g>
          ))}
        </svg>
        <div className="year-minimum"><span>{t("trainMinimum", { a: formatMoney(HIM.minimumBalance) })}</span></div>
        {RESERVE_DAY !== null && note("reserve", RESERVE_DAY, reserveAt, t("trainFund"))}
        {note("phone", phoneDay, phoneAt, <>{t("trainPhone")} {signed(-PHONE_PRICE)}</>)}
        {note("lowest", lowest, lowestAt, t("trainLowest", {
          a: signed(lows[lowest]), date: formatDate(dateOf(lowest), language, { day: "numeric", month: "long" }),
        }))}
        <motion.div className="year-marker" data-low={lows[day] < HIM.minimumBalance || undefined} style={spot(day, markerAt)}>
          <i /><b>{signed(lows[day])}</b>
        </motion.div>
      </div>
    </div>
  );
}
