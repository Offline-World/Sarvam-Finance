"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { translate } from "@/i18n";
import { unlockPlayer } from "@/voice/player";
import { Reveal } from "../home/reveal";
import { HeroStory } from "../home/hero-story";
import { Trust } from "../home/trust";
import { Brand } from "../app/brand";
import { OwnNumbers, Priya } from "../app/dialogs";
import { LanguagePicker, StorageNotice } from "../app/shell";
import { useApp, type AppView } from "../app/use-app";
import { canTalk } from "../priya/can-talk";
import { StationHero } from "../home/station-hero";

const never = () => () => {};
const useStarted = () => useSyncExternalStore(never, () => true, () => false);

export function HomePage() {
  const saved = useApp();
  // The hero is drawn first and the station after it, so the 3D never holds up the first screen.
  const view = useStarted() ? saved : null;
  const [editing, setEditing] = useState(false);
  const [talking, setTalking] = useState(false);
  const withPriya = view !== null && canTalk(view.app);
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
        <HeroStory key={language} t={t} language={language} onTry={() => {
            if (!withPriya) return setEditing(true);
            // Phones only play sound that a tap started, and she speaks first.
            unlockPlayer();
            setTalking(true);
          }} />

        <StationHero view={view} t={t} onOwn={() => setEditing(true)} />

        <Trust t={t} language={language} />
      </main>
      <footer className="home-foot">
        <p>{t("footer")}</p>
        <Link className="station-button" href="/ask">{t("homeAskAloud")}</Link>
        <nav aria-label={t("legal")}>
          <Link href="/privacy">Privacy</Link> <Link href="/terms">Terms</Link>
        </nav>
      </footer>
      {talking && <Priya onClose={() => setTalking(false)} />}
      {editing && <OwnNumbers onClose={() => setEditing(false)} />}
    </div>
  );
}
