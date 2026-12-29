import Image from "next/image";
import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { formatDate, formatMoney, type Language } from "@/i18n";
import cover from "../../../public/story/story-en.webp";
import type { AppView } from "../app/use-app";
import { FILMS, storyFacts } from "./story";
import "./film.css";

export interface FilmHandle {
  /** Play it with sound. Call it directly from the tap. */
  play: () => void;
}

/** His story, as wide as the page allows. The file is fetched only when someone presses play. */
export const Film = forwardRef<FilmHandle, { t: AppView["t"]; language: Language; onPlay: () => void; onTry: () => void }>(function Film({ t, language, onPlay, onTry }, handle) {
  const own = FILMS[language];
  const film = own ?? FILMS.en!;
  const section = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);

  const play = () => {
    onPlay();
    section.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    // Drawn before this tap is over, because phones only play sound that a tap started.
    flushSync(() => setStarted(true));
    // If it is refused, the player's own play button is there.
    video.current?.play().catch(() => {});
  };
  useImperativeHandle(handle, () => ({ play }));

  return (
    <section ref={section} id="film" className="film" aria-labelledby="film-title">
      <h2 id="film-title" className="home-title">{t("filmTitle")}</h2>
      <div className="film-stage">
        {started && !failed ? (
          // Its captions are part of the picture, in the film's own language.
          <video ref={video} src={film.src} poster={cover.src} controls playsInline preload="none" aria-label={t("filmTitle")} onError={() => setFailed(true)} />
        ) : (
          <button type="button" onClick={play} disabled={failed}>
            <Image src={cover} alt="" sizes="(min-width: 1500px) 1360px, 100vw" />
            <span className="film-play">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.500v17L21 12z" /></svg>
              {t("heroWatch")} <small>{t("heroLength", { m: Math.floor(film.seconds / 60), s: film.seconds % 60 })}</small>
            </span>
          </button>
        )}
      </div>
      <div className="film-foot">
        {!own && <p>{t("filmEnglish")}</p>}
        <button type="button" className="film-try" onClick={onTry}>{t("heroTry")}</button>
        <details open={failed || undefined}>
          <summary>{t("filmRead")}</summary>
          <Words t={t} language={language} />
        </details>
      </div>
    </section>
  );
});

/** The same story to read. */
function Words({ t, language }: { t: AppView["t"]; language: Language }) {
  const { price, boughtOn, lowest, lowestOn, waitUntil } = storyFacts();
  const day = (date: string) => formatDate(date, language);
  // Keeps the minus sign on the same line as its amount.
  const balance = formatMoney(lowest).replace("-", "-\u2060");
  return <p>{t("heroStory", { p: formatMoney(price), d: day(boughtOn), a: balance, l: day(lowestOn), w: day(waitUntil) })}</p>;
}
