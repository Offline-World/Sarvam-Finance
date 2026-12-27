"use client";

import { useInView } from "motion/react";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { formatMoney, type Language, type TextKey } from "@/i18n";
import { addDays } from "@/lib/money/dates";
import { SAMPLE_TODAY, sampleState } from "@/lib/money/sample";
import type { AppView } from "../app/use-app";
import { phoneBestDay, yearAfterPhone } from "./board-rows";
import { YearTrain } from "./year-train";
import "./trust.css";

const POINTS: [TextKey, TextKey][] = [
  ["trustOneTitle", "trustOneText"],
  ["trustTwoTitle", "trustTwoText"],
  ["trustThreeTitle", "trustThreeText"],
  ["trustFourTitle", "trustFourText"],
];

/** The year is checked once a visit. Coming back to the page shows it already done. */
let checked = false;

/** Always the made-up salaried person, so the picture and its words can't disagree. */
const SAMPLE = sampleState(SAMPLE_TODAY);
const BEST_DAY = phoneBestDay(SAMPLE);

/** A year checked a day at a time, one tile for each, and the four reasons the figure can be trusted. */
export function Trust({ t, language }: { t: AppView["t"]; language: Language }) {
  /** How many days from today they would buy the phone. Null until the train has been moved. */
  const [wait, setWait] = useState<number | null>(null);
  const low = useMemo(
    () => yearAfterPhone(SAMPLE, addDays(SAMPLE_TODAY, wait ?? 0)).map((balance) => balance < SAMPLE.minimumBalance),
    [wait],
  );
  const year = useRef<HTMLDivElement>(null);
  const seen = useInView(year, { once: true, amount: 0.4 });
  const [before] = useState(checked);
  useEffect(() => {
    if (seen) checked = true;
  }, [seen]);
  return (
    <section className="trust">
      <h2>{t("trustTitle")}</h2>
      <div className="trust-body">
        <figure>
          <YearTrain
            t={t} language={language} today={SAMPLE_TODAY} last={BEST_DAY}
            value={wait ?? 0} onChange={setWait} low={low.filter(Boolean).length}
          />
          <div ref={year} className="trust-year" data-seen={seen || before || undefined} data-moved={wait !== null || undefined} aria-hidden="true">
            {low.map((below, day) => (
              <i key={day} data-low={below || undefined} style={{ "--after": `${day * 4}ms` } as CSSProperties} />
            ))}
          </div>
          <p className="trust-key" aria-hidden="true">
            <span data-key="ok">{t("trustOk")}</span>
            <span data-key="low">{t("trustLow")}</span>
          </p>
          <figcaption>{t("trainScene", { saving: formatMoney(SAMPLE.monthlySaving) })}</figcaption>
        </figure>
        <ol>
          {POINTS.map(([title, text]) => (
            <li key={title}>
              <h3>{t(title)}</h3>
              <p>{t(text)}</p>
            </li>
          ))}
        </ol>
      </div>
      <p className="trust-limit">{t("trustLimit")}</p>
    </section>
  );
}
