"use client";

import { useMotionValueEvent, useScroll } from "motion/react";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { formatDate, formatMoney, type Language } from "@/i18n";
import { monthName } from "@/i18n/format";
import { addMonths, daysBetween } from "@/lib/money/dates";
import type { AppView } from "../app/use-app";
import { PHONE_PRICE } from "./board-rows";
import { HisDay } from "./his-day";
import { dateOf, HIM, LAST, YEARS, type Choice } from "./his-year";
import { useAsset } from "./use-asset";
import { below, signed, YearGraph } from "./year-graph";
import "./year-train.css";

const CHOICES: Choice[] = ["buys", "waits"];

/** The days on which a month begins, as numbers of days from the first. */
const FIRSTS = Array.from({ length: LAST + 1 }, (_, day) => day).filter((day) => dateOf(day).endsWith("-01"));
const WAITS_FOR = daysBetween(HIM.today, YEARS.waits.phoneOn);

/**
 * His year as a line that a train runs along. Its nose is at one day, and the graph under it and the man beside that
 * show the same day. An ordinary slider does the work: it is what a finger, a mouse, the arrow keys and a screen reader
 * move. Its handle is as long as the train and travels exactly as far, so the two never drift apart.
 *
 * The train comes in as the page is scrolled to it, and only then can it be dragged. Whoever has taken hold of it once,
 * or has reached it with the keyboard, finds it where they left it.
 */
export function HisYear({ t, language }: { t: AppView["t"]; language: Language }) {
  const [choice, setChoice] = useState<Choice>("buys");
  const [day, setDay] = useState(0);
  const [arrived, setArrived] = useState(false);
  const [held, setHeld] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);

  /** The sign stands at the day he waits for. */
  const sign = choice === "waits" ? WAITS_FOR / LAST : null;
  // Only read here, never handed to a style: the comment in hero-story.tsx says why.
  const { scrollYProgress: come } = useScroll({ target: line, offset: ["start end", "center 0.42"] });
  const { box, asset, failed } = useAsset(
    async (canvas, still) => (await import("../station/assets/train")).createTrain({
      canvas, still, track: track.current!, months: FIRSTS.map((first) => first / LAST),
      day: Number(YEARS.waits.phoneOn.slice(8)), at: day / LAST, arrived: held ? 1 : come.get(),
    }),
    (train) => {
      train.stand(sign);
      train.progress(day / LAST);
      train.arrive(held ? 1 : come.get());
    },
  );
  useMotionValueEvent(come, "change", (value) => {
    setArrived(value > 0.99);
    if (!held) asset.current?.arrive(value);
  });
  useEffect(() => asset.current?.progress(day / LAST), [asset, day]);
  // The language too, because it says which months have the room for a name, and so for a mast.
  useEffect(() => asset.current?.stand(sign), [asset, sign, language]);

  const hold = () => {
    setHeld(true);
    asset.current?.arrive(1, true);
  };
  const turnMonth = (event: KeyboardEvent) => {
    const months = event.key === "PageUp" ? 1 : event.key === "PageDown" ? -1 : 0;
    if (!months) return;
    event.preventDefault();
    setDay(Math.min(LAST, Math.max(0, daysBetween(HIM.today, addMonths(dateOf(day), months)))));
  };

  const { lows, below: count } = YEARS[choice];
  const names = useMemo(
    () => FIRSTS.map((first) => {
      const name = monthName(Number(dateOf(first).slice(5, 7)), language);
      return { name: language === "en" ? name.slice(0, 3) : name, at: first / LAST };
    }),
    [language],
  );
  const ready = arrived || held || failed;

  return (
    <div className="his-year">
      <header className="year-head">
        <div>
          <h2 id="his-year">{t("trainTitle")}</h2>
          <p id="his-year-help" className="year-help" data-ready={ready || undefined}>{t("trainHelp")}</p>
        </div>
        <div className="year-choice">
          <div className="station-tabs" role="group" aria-label={t("trainChoice", { price: formatMoney(PHONE_PRICE) })}>
            {CHOICES.map((name) => (
              <button key={name} type="button" aria-pressed={name === choice} onClick={() => setChoice(name)}>
                {t(name === "buys" ? "trainBuys" : "trainWaits", { date: formatDate(YEARS.waits.phoneOn, language, { day: "numeric", month: "long" }) })}
              </button>
            ))}
          </div>
          <p className="year-count" data-low={count > 0 || undefined} aria-live="polite"><b>{count}</b> {t("trainDays")}</p>
        </div>
      </header>

      <div ref={line} className="year-line" data-plain={failed || undefined} data-ready={ready || undefined}>
        {!failed && <div ref={box} className="year-picture" aria-hidden="true" />}
        <input
          type="range" min={0} max={LAST} value={day} aria-labelledby="his-year his-year-help"
          aria-valuetext={`${formatDate(dateOf(day), language)}. ${signed(lows[day])}. ${below(t, lows[day])}`}
          onChange={(event) => {
            hold();
            setDay(event.target.valueAsNumber);
          }}
          onFocus={hold} onKeyDown={turnMonth}
        />
      </div>

      <figure className="year-ground">
        <div ref={track} className="year-track" aria-hidden="true">
          <ol className="year-months" lang={language}>
            {names.map(({ name, at }) => <li key={name} style={{ "--at": at } as CSSProperties}>{name}</li>)}
          </ol>
          <YearGraph t={t} language={language} day={day} choice={choice} />
        </div>
        <HisDay t={t} language={language} day={day} choice={choice} />
        <figcaption>{t("trainScene", { saving: formatMoney(HIM.monthlySaving) })}</figcaption>
      </figure>
    </div>
  );
}
