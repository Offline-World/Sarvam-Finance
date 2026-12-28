"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { translate } from "@/i18n";
import { playRecording, unlockPlayer, type Playback } from "@/voice/player";
import { Reveal } from "../home/reveal";
import { Film, type FilmHandle } from "../home/film";
import { Welcome } from "../home/welcome";
import { Doors } from "../home/doors";
import { Languages } from "../home/languages";
import { TwoDates } from "../home/two-dates";
import { Brand } from "../app/brand";
import { OwnNumbers, Priya } from "../app/dialogs";
import { LanguagePicker, StorageNotice } from "../app/shell";
import { useApp, type AppView } from "../app/use-app";
import { switchRole } from "../app/store";
import "../home/home.css";

const Tour = dynamic(() => import("../home/tour").then((module) => module.Tour), { ssr: false });

const never = () => () => {};
const useStarted = () => useSyncExternalStore(never, () => true, () => false);

export function HomePage() {
  const saved = useApp();
  // The page is drawn with the sample first. What it saved is known only once the browser has started.
  const view = useStarted() ? saved : null;
  const [editing, setEditing] = useState(false);
  const [talking, setTalking] = useState(false);
  const [touring, setTouring] = useState(false);
  const film = useRef<FilmHandle>(null);
  const greeting = useRef<Playback>(undefined);
  // English until the browser's saved language is known, so the page is readable straight away.
  const language = view?.language ?? "en";
  const t: AppView["t"] = view?.t ?? ((key, values) => translate("en", key, values));
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  /** Priya builds a year from a salary, or changes the one she built before. A rider or a shop that was open is left as it is. */
  const start = () => {
    switchRole("me");
    // Phones only play sound that a tap started, and she speaks first.
    unlockPlayer();
    setTalking(true);
  };
  const watch = () => {
    greeting.current?.stop();
    film.current?.play();
  };
  const hear = () => {
    greeting.current = playRecording(`/voice/priya/${language}-guide-hi.mp3`);
    greeting.current.done.catch((error) => console.warn("Priya couldn't be heard", error));
  };
  // The greeting would talk over whatever comes next.
  useEffect(() => () => greeting.current?.stop(), []);

  return (
    <div className="home station">
      <Reveal />
      <header className="home-bar">
        <Brand />
        <a className="home-how" href="#how">{t("homeHow")}</a>
        <LanguagePicker align="right" />
      </header>
      <main>
        <StorageNotice />
        <Welcome
          t={t}
          language={language}
          onStart={start}
          onWatch={watch}
          onHear={hear}
          onShow={() => {
            unlockPlayer();
            setTouring(true);
          }}
        />
        <Film key={language} ref={film} t={t} language={language} onTry={start} />

        {/* The form asks about a salary, so a shop isn't offered it. */}
        <Doors t={t} language={language} onOwn={view?.app.role === "business" ? undefined : () => setEditing(true)} />
        <TwoDates t={t} language={language} />
        <Languages view={view} t={t} />
      </main>
      <footer className="home-foot">
        <p>{t("footer")}</p>
        <nav aria-label={t("legal")}>
          <Link href="/privacy">Privacy</Link> <Link href="/terms">Terms</Link>
        </nav>
      </footer>
      {touring && <Tour t={t} language={language} onWatch={watch} onStart={start} onClose={() => setTouring(false)} />}
      {talking && <Priya onClose={() => setTalking(false)} />}
      {editing && <OwnNumbers onClose={() => setEditing(false)} />}
    </div>
  );
}
