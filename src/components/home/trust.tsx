"use client";

import { useInView } from "motion/react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { TextKey } from "@/i18n";
import type { AppView } from "../app/use-app";
import "./trust.css";

const POINTS: [TextKey, TextKey][] = [
  ["trustOneTitle", "trustOneText"],
  ["trustTwoTitle", "trustTwoText"],
  ["trustThreeTitle", "trustThreeText"],
  ["trustFourTitle", "trustFourText"],
];

/** The year is checked once a visit. Coming back to the page shows it already done. */
let checked = false;

interface Props {
  t: AppView["t"];
  /** Whether each day of the year ahead goes below the minimum. */
  low: boolean[];
  caption: string;
}

/** A year checked a day at a time, one tile for each, and the four reasons the figure can be trusted. */
export function Trust({ t, low, caption }: Props) {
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
          <div ref={year} className="trust-year" data-seen={seen || before || undefined} aria-hidden="true">
            {low.map((below, day) => (
              <i key={day} data-low={below || undefined} style={{ "--after": `${day * 4}ms` } as CSSProperties} />
            ))}
          </div>
          <p className="trust-key" aria-hidden="true">
            <span data-key="ok">{t("trustOk")}</span>
            <span data-key="low">{t("trustLow")}</span>
          </p>
          <figcaption>{caption}</figcaption>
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
