"use client";

import type { Language, TextKey } from "@/i18n";
import type { AppView } from "../app/use-app";
import { HisYear } from "./his-year-view";
import "./trust.css";

const POINTS: [TextKey, TextKey][] = [
  ["trustOneTitle", "trustOneText"],
  ["trustTwoTitle", "trustTwoText"],
  ["trustThreeTitle", "trustThreeText"],
  ["trustFourTitle", "trustFourText"],
];

/** A year of one man's money, a day at a time, and the four reasons its figures can be trusted. */
export function Trust({ t, language }: { t: AppView["t"]; language: Language }) {
  return (
    <section className="trust">
      <HisYear t={t} language={language} />
      <div className="trust-why">
        <h2>{t("trustTitle")}</h2>
        <ol>
          {POINTS.map(([title, text]) => (
            <li key={title}>
              <h3>{t(title)}</h3>
              <p>{t(text)}</p>
            </li>
          ))}
        </ol>
        <p className="trust-limit">{t("trustLimit")}</p>
      </div>
    </section>
  );
}
