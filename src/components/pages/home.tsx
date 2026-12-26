"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatDate, translate } from "@/i18n";
import { OwnNumbers } from "../app/own-numbers";
import { LanguagePicker } from "../app/shell";
import { ThemePicker } from "../app/theme";
import { useApp, type AppView } from "../app/use-app";
import { Brand } from "../app/brand";
import "../home/demos.css";
import { LanguageDemo } from "../home/language-demo";
import { SafeDemo } from "../home/safe-demo";
import { YearHero } from "../home/year-hero";

export function HomePage() {
  const view = useApp();
  const [editing, setEditing] = useState(false);
  // English until the browser's saved language is known, so the page is readable straight away.
  const language = view?.language ?? "en";
  const t: AppView["t"] = view?.t ?? ((key, values) => translate("en", key, values));
  const date: AppView["date"] = (day, options) => (day ? formatDate(day, language, options) : t("never"));
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  return (
    <div className="home">
      <header className="home-top">
        <Brand />
        <div className="top-tools">
          <LanguagePicker align="right" />
          <ThemePicker />
        </div>
      </header>
      <main>
        <YearHero view={view} onOwn={() => setEditing(true)} />

        <div className="home-room">
          <SafeDemo view={{ t, date }} />
          <LanguageDemo t={t} language={language} ready={view !== null} />
        </div>
      </main>
      <footer className="home-foot">
        <p>{t("footer")}</p>
        <nav aria-label={t("legal")}>
          <Link href="/privacy">Privacy</Link> <Link href="/terms">Terms</Link>
        </nav>
      </footer>
      {editing && <OwnNumbers onClose={() => setEditing(false)} />}
    </div>
  );
}
