import Image from "next/image";
import { formatMoney, type Language } from "@/i18n";
import { wordsOf } from "@/voice/spoken-words";
import coin from "../../../public/home/coin-face.webp";
import coinTilt from "../../../public/home/coin-tilt.webp";
import manWorried from "../../../public/home/man-worried.webp";
import { sampleName } from "../app/sample-names";
import { Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import { PriyaPicture } from "../priya/picture";
import { Spoken } from "../priya/spoken";
import { TAGS } from "./story";
import type { Greeting } from "./use-greeting";
import "./welcome.css";

interface Props {
  t: AppView["t"];
  language: Language;
  greeting: Greeting;
  onStart: () => void;
  onWatch: () => void;
  onShow: () => void;
}

/** The first screen: Priya says who she is and asks what someone would like to do. Srishanth stands beside her, short of money. */
export function Welcome({ t, language, greeting, onStart, onWatch, onShow }: Props) {
  const [hi, line] = [t("guideHi"), t("guideLine")];
  /** Part of her greeting, with as many of its words as she has said. */
  const said = (text: string, before: number) => (
    <Spoken text={text} saying={greeting.words === Infinity ? null : { texts: [text], index: 0, words: greeting.words - before }} />
  );
  return (
    <section className="hello">
      <div className="hello-priya">
        <PriyaPicture name="hello" sizes="(min-width: 1100px) 300px, 40vw" first />
      </div>
      <div className="hello-words">
        <h1>{said(hi, 0)}</h1>
        <p>{said(line, wordsOf(hi).length)}</p>
        <div className="hello-ways">
          <button type="button" className="station-button hello-main" onClick={onStart}>
            {t("guideStart")}
          </button>
          <button type="button" className="station-button" onClick={onWatch}>
            <svg viewBox="0 0 24 24" width="22" aria-hidden="true"><path d="M6 3.500v17L21 12z" fill="currentColor" /></svg>
            {t("guideWatch")}
          </button>
          <button type="button" className="station-button" onClick={onShow}>{t("guideShow")}</button>
        </div>
        <button type="button" className="hello-hear" data-waiting={greeting.waiting || undefined} onClick={greeting.hear}>
          <Icon name="listen" size={24} /> {t("guideHear")}
        </button>
      </div>
      <div className="hello-him" aria-hidden="true">
        <Image className="hello-coin" src={coin} alt="" sizes="96px" />
        <Image className="hello-coin" src={coinTilt} alt="" sizes="96px" />
        <Image className="hello-coin" src={coin} alt="" sizes="96px" />
        <Image className="hello-man" src={manWorried} alt="" sizes="(max-width: 1099px) 200px, 24vw" />
        <span className="hello-tags">
          {TAGS.map(({ name, amount }) => <span key={name}>{sampleName(name, language)} {formatMoney(amount)}</span>)}
        </span>
      </div>
    </section>
  );
}
