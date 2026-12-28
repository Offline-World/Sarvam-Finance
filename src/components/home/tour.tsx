import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Language, TextKey } from "@/i18n";
import type { AppView } from "../app/use-app";
import { Face } from "../priya/face";
import { Spoken } from "../priya/spoken";
import { useVoice, type Line } from "../priya/use-voice";
import "./tour.css";

/** Each stop: the part of the page she shows, and what she says there. */
const STOPS: { part: string; text: TextKey; line: Line }[] = [
  { part: ".film", text: "guideFilm", line: "guide-film" },
  { part: ".doors", text: "guidePeople", line: "guide-people" },
  { part: ".dates", text: "guideDates", line: "guide-dates" },
  { part: ".languages", text: "guideLanguages", line: "guide-languages" },
  { part: ".welcome", text: "guideEnd", line: "guide-end" },
];

/** Priya goes down the page with someone, one part at a time, and ends by offering to start. */
export function Tour({ t, language, onWatch, onStart, onClose }: {
  t: AppView["t"];
  language: Language;
  onWatch: () => void;
  onStart: () => void;
  onClose: () => void;
}) {
  const [at, setAt] = useState(0);
  const { say, saying, speaking, stop } = useVoice(language, [t(STOPS[0].text)]);
  const router = useRouter();
  const next = useRef<HTMLButtonElement>(null);
  const { text } = STOPS[at];
  const last = at === STOPS.length - 1;

  const go = (to: number) => {
    setAt(to);
    void say(STOPS[to].line, t(STOPS[to].text));
  };
  useEffect(() => {
    // After this start has settled: in development React starts everything twice, and the first one is stopped.
    const hello = setTimeout(() => go(0));
    next.current?.focus({ preventScroll: true });
    return () => clearTimeout(hello);
    // Said once, when she starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const part = document.querySelector(STOPS[at].part);
    part?.setAttribute("data-toured", "");
    part?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    return () => part?.removeAttribute("data-toured");
  }, [at]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    addEventListener("keydown", close);
    return () => removeEventListener("keydown", close);
  }, [onClose]);

  const leave = (then: () => void) => () => {
    stop();
    onClose();
    then();
  };
  return (
    <aside className="tour" aria-label={t("guideShow")}>
      <Face speaking={speaking} />
      <div className="tour-words">
        <p aria-live="polite"><Spoken text={t(text)} saying={saying} /></p>
        <div className="tour-act">
          {at === 0 && <button type="button" className="station-button" onClick={leave(onWatch)}>{t("guideWatch")}</button>}
          {last && <button type="button" className="station-button" onClick={leave(onStart)}>{t("guideStart")}</button>}
          {last
            ? <button type="button" className="tour-link" onClick={leave(() => router.push("/today"))}>{t("guideLook")}</button>
            : <button ref={next} type="button" className={at === 0 ? "tour-link" : "station-button"} onClick={() => go(at + 1)}>{t("priyaNext")}</button>}
          {at > 0 && <button type="button" className="tour-link" onClick={() => go(at - 1)}>{t("guideBack")}</button>}
          <span>{t("guideOf", { n: at + 1, m: STOPS.length })}</span>
        </div>
      </div>
      <button type="button" className="tour-close" aria-label={t("guideStop")} onClick={leave(() => {})}>×</button>
    </aside>
  );
}
