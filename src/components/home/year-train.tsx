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

/** The first day of each month on the way, and how far along the line it is. */
function stops(today: ISODate, days: number, language: Language) {
  const firsts: { name: string; at: number }[] = [];
  for (let day = 1; day <= days; day++) {
    const date = addDays(today, day);
    if (!date.endsWith("-01")) continue;
    const month = monthName(Number(date.slice(5, 7)), language);
    firsts.push({ name: language === "en" ? month.slice(0, 3) : month, at: day / days });
  }
  return firsts;
}

/**
 * The day they would buy the phone, as a train on a line through the year. Under the train is an ordinary slider,
 * which does all the work: it is what a finger, a mouse, the arrow keys and a screen reader move. Its handle is as
 * wide as the train and travels exactly as far, so the two never drift apart.
 */
export function YearTrain({ t, language, today, last, value, onChange, low }: Props) {
  const days = daysBetween(today, last);
  const date = formatDate(addDays(today, value), language);
  const months = useMemo(() => stops(today, days, language), [today, days, language]);
  const { box, asset, failed } = useAsset(
    async (canvas, still) => (await import("../station/assets/train")).createTrain({ canvas, still }),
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
