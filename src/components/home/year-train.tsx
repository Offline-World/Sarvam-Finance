"use client";

import { useEffect, useMemo, type CSSProperties } from "react";
import { formatDate, formatMoney, type Language } from "@/i18n";
import { monthName } from "@/i18n/format";
import { addDays, daysBetween, type ISODate } from "@/lib/money/dates";
import type { AppView } from "../app/use-app";
import { PHONE_PRICE } from "./board-rows";
import { useAsset } from "./use-asset";
import "./year-train.css";

interface Props {
  t: AppView["t"];
  language: Language;
  today: ISODate;
  /** The last stop: the first day that leaves every day of the year above the minimum. */
  last: ISODate;
  /** How many days from today they would pay. */
  value: number;
  onChange: (days: number) => void;
  /** The days that would fall below the minimum. */
  low: number;
}

/** Moving a week at a time reaches the last stop exactly. A test checks that it does. */
export const TRAIN_STEP = 7;

/** A month that begins this close to the last stop gets no mast of its own: the sign there stands for it. */
const NEAR_THE_END = 14;

/** The first day of each month on the way, how far along the line it is, and then the month of the last stop. */
function stops(today: ISODate, days: number, language: Language) {
  const stop = (day: number) => {
    const month = monthName(Number(addDays(today, day).slice(5, 7)), language);
    return { name: language === "en" ? month.slice(0, 3) : month, at: day / days };
  };
  const firsts: { name: string; at: number }[] = [];
  for (let day = 1; day <= days - NEAR_THE_END; day++) if (addDays(today, day).endsWith("-01")) firsts.push(stop(day));
  return [...firsts, stop(days)];
}

/**
 * The day they would buy the phone, as a train on a line through the year. Under the train is an ordinary slider,
 * which does all the work: it is what a finger, a mouse, the arrow keys and a screen reader move. Its handle is as
 * wide as the train and travels exactly as far, so the two never drift apart. The nose of the train is at the chosen day.
 */
export function YearTrain({ t, language, today, last, value, onChange, low }: Props) {
  const days = daysBetween(today, last);
  const date = formatDate(addDays(today, value), language);
  const months = useMemo(() => stops(today, days, language), [today, days, language]);
  const { box, asset, failed } = useAsset(
    async (canvas, still) => (await import("../station/assets/train")).createTrain({
      canvas, still, months: months.slice(0, -1).map(({ at }) => at), day: Number(last.slice(8)),
    }),
    (train) => train.progress(value / days),
  );
  useEffect(() => asset.current?.progress(value / days), [asset, value, days]);

  return (
    <div className="year-train">
      <label htmlFor="year-train">
        {t("trainAsk", { price: formatMoney(PHONE_PRICE) })} <span>{t("trainHelp")}</span>
      </label>
      <div className="year-train-line" data-plain={failed || undefined}>
        {!failed && <div ref={box} className="year-train-picture" aria-hidden="true" />}
        <input
          id="year-train" type="range" min={0} max={days} step={TRAIN_STEP} value={value}
          aria-valuetext={`${date}. ${low} ${t("trainDays")}`}
          onChange={(event) => onChange(event.target.valueAsNumber)}
        />
      </div>
      <ol className="year-train-months" aria-hidden="true">
        {months.map(({ name, at }) => <li key={name} style={{ "--at": at } as CSSProperties}>{name}</li>)}
      </ol>
      <div className="year-train-result" aria-hidden="true">
        <p className="year-train-date">{date}</p>
        <p className="year-train-days" data-low={low > 0 || undefined}><b>{low}</b> {t("trainDays")}</p>
      </div>
    </div>
  );
}
