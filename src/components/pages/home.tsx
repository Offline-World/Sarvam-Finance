"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatMoney, translate } from "@/i18n";
import { SAMPLE_TODAY, sampleState } from "@/lib/money/sample";
import { PHONE_PRICE, yearAfterPhone } from "../home/board-rows";
import { Reveal } from "../home/reveal";
import { HeroStory } from "../home/hero-story";
import { Trust } from "../home/trust";
import { Brand } from "../app/brand";
import { OwnNumbers } from "../app/own-numbers";
import { LanguagePicker, StorageNotice } from "../app/shell";
import { useApp, type AppView } from "../app/use-app";
import { StationHero } from "../home/station-hero";

/** The trust story always shows the made-up person, so its picture and its sentence can't disagree. */
const SAMPLE = sampleState(SAMPLE_TODAY);
const YEAR = yearAfterPhone(SAMPLE);
const LOW = YEAR.map((low) => low < SAMPLE.minimumBalance);
const DAYS_SHORT = LOW.filter(Boolean).length;

export function HomePage() {
  const view = useApp();
  const [editing, setEditing] = useState(false);
  // English until the browser's saved language is known, so the page is readable straight away.
  const language = view?.language ?? "en";
  const t: AppView["t"] = view?.t ?? ((key, values) => translate("en", key, values));
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  return (
    <div className="home station">
      <Reveal />
      <header className="home-bar">
        <Brand />
        <LanguagePicker align="right" />
      </header>
      <main>
        <StorageNotice />
        <HeroStory t={t} />

        <StationHero view={view} t={t} onOwn={() => setEditing(true)} />

        <Trust t={t} low={LOW} caption={t("trustScene", { days: DAYS_SHORT, price: formatMoney(PHONE_PRICE) })} />
      </main>
      <footer className="home-foot">
        <p>{t("footer")}</p>
        <Link className="station-button" href="/ask">{t("homeAskAloud")}</Link>
        <nav aria-label={t("legal")}>
          <Link href="/privacy">Privacy</Link> <Link href="/terms">Terms</Link>
        </nav>
      </footer>
      {editing && <OwnNumbers onClose={() => setEditing(false)} />}
    </div>
  );
}
