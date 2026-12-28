"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { formatDate, formatMoney, type Language } from "@/i18n";
import coin from "../../../public/home/coin-face.webp";
import coinTilt from "../../../public/home/coin-tilt.webp";
import manWorried from "../../../public/home/man-worried.webp";
import { sampleName } from "../app/sample-names";
import type { AppView } from "../app/use-app";
import { PHONE_PRICE } from "./board-rows";
import { FILMS, storyFacts, TAGS } from "./story";
import "./hero-story.css";

interface Props {
  t: AppView["t"];
  language: Language;
  /** Open the way to enter their own numbers. */
  onTry: () => void;
}

/** The first screen: one person's question, his story, and the way to ask about your own money. */
export function HeroStory({ t, language, onTry }: Props) {
  const film = FILMS[language];
  const video = useRef<HTMLVideoElement>(null);
  const [scene, setScene] = useState<"picture" | "film" | "ended" | "words">("picture");

  const watch = () => {
    if (!film) return setScene("words");
    // Drawn before this tap is over, because phones only play sound that a tap started.
    flushSync(() => setScene("film"));
    // If it is refused, the player's own play button is there.
    video.current?.play().catch(() => {});
  };
  const label = t(film ? "heroWatch" : "heroRead");

  return (
    <section className="hero">
      <div className="hero-words">
        <h1>{t("heroTitle", { p: formatMoney(PHONE_PRICE) })}</h1>
        <p>{t("heroLine")}</p>
        <div className="hero-actions">
          {scene === "picture" && (
            <button type="button" className="station-button hero-watch" onClick={watch}>
              {label}
              {film && <small>{t("heroLength", { m: Math.floor(film.seconds / 60), s: film.seconds % 60 })}</small>}
            </button>
          )}
          <button type="button" className="hero-skip" onClick={onTry}>{t("heroSkip")}</button>
        </div>
      </div>

      <div className="hero-stage" data-scene={scene}>
        {scene === "picture" && (
          <button type="button" className="hero-picture" aria-label={label} onClick={watch}>
            <Image className="hero-coin" src={coin} alt="" sizes="96px" />
            <Image className="hero-coin" src={coinTilt} alt="" sizes="96px" />
            <Image className="hero-coin" src={coin} alt="" sizes="96px" />
            <Image className="hero-man" src={manWorried} alt="" sizes="(max-width: 899px) 70vw, 420px" preload fetchPriority="high" />
            <span className="hero-tags" aria-hidden="true">
              {TAGS.map(({ name, amount }) => <span key={name}>{sampleName(name, language)} {formatMoney(amount)}</span>)}
            </span>
            <span className="hero-play" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d={film ? "M7 3.500v17L21 12z" : "M4 6h16M4 12h16M4 18h10"} /></svg>
              <span>{label}</span>
            </span>
          </button>
        )}
        {(scene === "film" || scene === "ended") && film && (
          // Its captions are part of the picture, in the film's own language.
          <video
            key={film.src}
            ref={video}
            src={film.src}
            controls={scene === "film"}
            playsInline
            preload="none"
            aria-label={label}
            onEnded={() => setScene("ended")}
            onError={() => setScene("words")}
          />
        )}
        {(scene === "ended" || scene === "words") && (
          <div className="hero-after">
            {scene === "words" && <Words t={t} language={language} />}
            <button type="button" className="station-button" onClick={onTry}>{t("heroTry")}</button>
            {scene === "ended" && <button type="button" className="hero-skip" onClick={watch}>{t("heroAgain")}</button>}
          </div>
        )}
      </div>
    </section>
  );
}

/** The same story to read, when there is no film to play. */
function Words({ t, language }: Pick<Props, "t" | "language">) {
  const { price, boughtOn, lowest, lowestOn, waitUntil } = storyFacts();
  const day = (date: string) => formatDate(date, language);
  // Keeps the minus sign on the same line as its amount.
  const balance = formatMoney(lowest).replace("-", "-\u2060");
  return (
    <p role="status">
      {t("heroStory", { p: formatMoney(price), d: day(boughtOn), a: balance, l: day(lowestOn), w: day(waitUntil) })}
    </p>
  );
}
