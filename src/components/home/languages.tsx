"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LANGUAGE_NAMES, LANGUAGES } from "@/i18n/languages";
import type { VoicePhase } from "../ask/home-voice";
import type { AppView } from "../app/use-app";
import { HearExamples } from "./hear-example";
import { whenNearAndIdle } from "./when-near";
import "./languages.css";

/** Fetched when the reader gets near it, so the microphone's code doesn't hold up the first screen. */
const HomeVoice = dynamic(() => import("../ask/home-voice").then((module) => module.HomeVoice), { ssr: false });

const NAMED = (["hi", "te", "ta", "en"] as const).map((code) => LANGUAGE_NAMES[code]);

/** Ask Priya aloud, or hear answers recorded earlier. */
export function Languages({ view, t }: {
  /** Null until the browser's saved numbers and language are known. */
  view: AppView | null;
  t: AppView["t"];
}) {
  const voice = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [phase, setPhase] = useState<VoicePhase>("ready");
  useEffect(() => whenNearAndIdle(voice.current!, () => setNear(true)), []);

  return (
    <section className="languages" aria-labelledby="languages-title">
      <div className="languages-priya">
        {/* Already small and in the best format, so the image service has nothing to add. */}
        <Image src="/priya/invite.webp" width={341} height={720} alt="" unoptimized />
      </div>
      <div className="languages-words">
        <h2 id="languages-title" className="home-title">{t("homeLanguages", { n: LANGUAGES.length })}</h2>
        <p className="home-lead">{t("homeLanguagesLine", { x: NAMED.join(", "), n: LANGUAGES.length - NAMED.length })}</p>
        <HearExamples t={t} quiet={phase !== "ready" && phase !== "answered"} />
      </div>
      <div ref={voice} className="languages-voice">
        {near && view && <HomeVoice view={view} onMoment={(moment) => setPhase(moment.phase)} />}
        <Link href="/ask">{t("askType")}</Link>
      </div>
    </section>
  );
}
