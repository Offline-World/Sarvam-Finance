"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatDate, formatMoney, translate } from "@/i18n";
import { addDays, daysBetween } from "@/lib/money/dates";
import { SAMPLE_TODAY, sampleState } from "@/lib/money/sample";
import { newId, update } from "../app/store";
import { Button, Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import { bestDay, COIN_RUPEES, PHONE, YEAR_DAYS, yearAfter } from "./year";
import type { YearScene } from "./year-scene";

/** Long enough to read what buying today does, before the phone moves to the day that works. */
const READ_MS = 4_200;

const state = sampleState(SAMPLE_TODAY);
const untouched = yearAfter(state, 0, 0).gaps;
const dates = Array.from({ length: YEAR_DAYS }, (_, i) => addDays(state.today, i));
const monthStarts = dates.flatMap((date, i) => (i === 0 || date.endsWith("-01") ? [i] : []));

/** The headline's question, answered by a year of real calculations on the sample person. */
export function YearHero({ view, onOwn }: { view: AppView | null; onOwn: () => void }) {
  const language = view?.language ?? "en";
  const t: AppView["t"] = view?.t ?? ((key, values) => translate("en", key, values));
  const router = useRouter();
  const best = useMemo(() => daysBetween(state.today, bestDay(state, PHONE.price)!), []);
  const [day, setDay] = useState(0);
  const [touched, setTouched] = useState(false);
  const year = useMemo(() => yearAfter(state, PHONE.price, day), [day]);
  const pick = (next: number) => {
    setTouched(true);
    setDay(next);
  };
  const { stage, canvas, tag, months, drawn } = useScene(year.gaps, day, pick);

  // Shows buying today first, then the recommended day, unless the visitor has started choosing.
  useEffect(() => {
    if (!drawn || touched || day === best) return;
    const timer = setTimeout(() => setDay(best), READ_MS);
    return () => clearTimeout(timer);
  }, [drawn, touched, day, best]);

  const price = formatMoney(PHONE.price);
  const on = (i: number) => formatDate(dates[i], language, { day: "numeric", month: "long" });
  const values = { p: price, d: on(day), n: year.daysUnder, m: formatMoney(state.minimumBalance) };
  const safe = year.daysUnder === 0;
  const title = safe ? t("buyOn", values) : day === 0 ? t("notToday") : t("notOn", values);
  const why = [
    t(safe ? "yearSafe" : day === 0 ? "yearUnderToday" : "yearUnder", values),
    year.paused > 0 && t("storyPause", { n: year.paused }),
  ]
    .filter(Boolean)
    .join(" ");

  const openAnswer = () => {
    update((draft) => {
      const question = t("heroQuestion");
      if (draft.turns.at(-1)?.question === question) return;
      draft.turns.push({
        id: newId(),
        question,
        mentions: [],
        state: view!.state,
        result: { tool: "purchase", inputs: PHONE, wantsEmi: false },
      });
    });
    router.push("/ask");
  };

  return (
    <section className="year-hero" ref={stage} data-drawn={drawn || undefined}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="year-marks" aria-hidden="true">
        {monthStarts.map((start, i) => (
          <span key={start} ref={(element) => void (months.current[i] = element && { day: start, element })}>
            {formatDate(dates[start], language, { month: "short" })}
          </span>
        ))}
        <b ref={tag} data-safe={safe}>
          {on(day)}
        </b>
      </div>
      <div className="year-words">
        <h1>{t("heroTitle")}</h1>
        <p className="lead">{t("heroText")}</p>
        <div className="year-answer" role="status">
          <p className={`year-title ${safe ? "is-safe" : "is-unsafe"}`}>
            <Icon name={safe ? "safe" : "unsafe"} size={30} />
            <span>{title}</span>
          </p>
          <p>{why}</p>
        </div>
        <label className="year-slider">
          <span>{t("yearDrag")}</span>
          <input
            type="range"
            min={0}
            max={YEAR_DAYS - 1}
            value={day}
            aria-valuetext={`${on(day)}. ${title}`}
            onChange={(event) => pick(Number(event.target.value))}
          />
        </label>
        <div className="row">
          {view?.app.mode === "own" ? (
            <Link className="button button-main" href="/today">
              {t("openMine")}
            </Link>
          ) : (
            <Button look="main" disabled={!view} onClick={openAnswer}>
              {t("seeAnswer")}
            </Button>
          )}
          <Button disabled={!view} onClick={onOwn}>
            {t("own")}
          </Button>
        </div>
        <p className="muted small">
          {t("yearLegend", { c: formatMoney(COIN_RUPEES), m: values.m })} {t("sampleNote")}
        </p>
      </div>
    </section>
  );
}

/** Loads the 3D picture after the words are on screen. Without WebGL the words and slider still work. */
function useScene(gaps: number[], day: number, onPick: (day: number) => void) {
  const stage = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const tag = useRef<HTMLElement>(null);
  const months = useRef<({ day: number; element: HTMLElement } | null)[]>([]);
  const scene = useRef<YearScene | null>(null);
  const latest = useRef({ gaps, day, onPick });
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    latest.current = { gaps, day, onPick };
  });

  useEffect(() => {
    let gone = false;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = async () => {
      const [{ createYearScene }] = await Promise.all([import("./year-scene"), document.fonts.ready]);
      if (gone || !canvas.current || !tag.current) return;
      const made = createYearScene({
        canvas: canvas.current,
        months: months.current.filter((month) => month !== null),
        tag: tag.current,
        dates,
        still,
        onPick: (picked) => latest.current.onPick(picked),
      });
      scene.current = made;
      made.setPrice(formatMoney(PHONE.price));
      made.begin(untouched);
      made.show(latest.current.gaps, latest.current.day, still ? "still" : "drop");
      setDrawn(true);
    };
    start().catch((error: unknown) => {
      // The words and slider answer the question without the picture.
      console.warn("The 3D year could not be drawn", error);
      setDrawn(true);
    });
    return () => {
      gone = true;
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    scene.current?.show(gaps, day, still ? "still" : "move");
  }, [gaps, day]);

  return { stage, canvas, tag, months, drawn };
}
