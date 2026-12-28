import { useEffect, useState, type CSSProperties } from "react";
import { wordsOf } from "@/voice/spoken-words";
import type { Language } from "@/i18n";
import { Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import { PriyaPicture } from "../priya/picture";
import { signLifts } from "./reveal";
import "./welcome.css";

interface Props {
  t: AppView["t"];
  language: Language;
  onStart: () => void;
  onWatch: () => void;
  onShow: () => void;
  onHear: () => void;
}

/** The first screen: Priya says who she is and asks what someone would like to do. */
export function Welcome({ t, language, onStart, onWatch, onShow, onHear }: Props) {
  /** Her words come in once the opening sign has gone. Without that code, they are simply there. */
  const [arrives, setArrives] = useState(false);
  useEffect(() => {
    let here = true;
    void signLifts.then(() => here && setArrives(true));
    return () => {
      here = false;
    };
  }, []);
  return (
    <section className="welcome" data-arrives={arrives || undefined}>
      <div className="welcome-priya">
        <PriyaPicture name="hello" sizes="(min-width: 1000px) 340px, 40vw" first />
      </div>
      <div className="welcome-words">
        <h1>{t("guideHi")}</h1>
        <p key={language}>
          {wordsOf(t("guideLine")).map((word, i) => <span key={i} style={{ "--word": i } as CSSProperties}>{word} </span>)}
        </p>
        <div className="welcome-ways">
          <button type="button" className="station-button welcome-main" onClick={onStart}>
            {t("guideStart")}
          </button>
          <button type="button" className="station-button" onClick={onWatch}>
            <svg viewBox="0 0 24 24" width="22" aria-hidden="true"><path d="M6 3.500v17L21 12z" fill="currentColor" /></svg>
            {t("guideWatch")}
          </button>
          <button type="button" className="station-button" onClick={onShow}>{t("guideShow")}</button>
        </div>
        <button type="button" className="welcome-hear" onClick={onHear}>
          <Icon name="listen" size={24} /> {t("guideHear")}
        </button>
      </div>
    </section>
  );
}
