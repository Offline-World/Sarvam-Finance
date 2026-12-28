import { useMemo, useState } from "react";
import { unlockPlayer } from "@/voice/player";
import { Button, Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import { PriyaPicture } from "../priya/picture";
import { sentence } from "../priya/readback";
import { Spoken } from "../priya/spoken";
import { useVoice } from "../priya/use-voice";
import { pitchFor } from "./pitch";
import "./pitch.css";

/** Priya says what could be saved, how much, and what it changes. The options come after she has finished. */
export function PriyaPitch({ view, told, onTold }: { view: AppView; told: boolean; onTold: () => void }) {
  const { app, state, t, language } = view;
  const { sayNumbers, saying, speaking, stop } = useVoice(language);
  /** What she said last. Kept as it was while she speaks, and worked out again when asked again. */
  const [said, setSaid] = useState<ReturnType<typeof pitchFor> | null>(null);
  const words = useMemo(() => said && sentence(said.request), [said]);

  const tell = async () => {
    // Phones only play sound that a tap started, and hers arrives a moment later.
    unlockPlayer();
    const pitch = pitchFor(app, state, language);
    setSaid(pitch);
    await sayNumbers(pitch.request, sentence(pitch.request));
    onTold();
  };
  const skip = () => {
    stop();
    onTold();
  };

  return (
    <section className="pitch" data-said={said !== null || undefined}>
      <PriyaPicture name={said ? "invite" : "hello"} sizes="(min-width: 760px) 260px, 110px" first />
      <div className="pitch-words">
        <h1>{t("pitchTitle")}</h1>
        <p className="pitch-says" aria-live="polite">{words ? <Spoken text={words} saying={saying} /> : t("pitchLead")}</p>
        {said && said.facts.length > 0 && (
          <dl className="pitch-facts" data-waiting={saying !== null || undefined}>
            {said.facts.map(({ name, value, note }) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
                {note && <dd>{note}</dd>}
              </div>
            ))}
          </dl>
        )}
        <div className="row pitch-act">
          <Button look="main" disabled={speaking} onClick={() => void tell()}>
            <Icon name="listen" size={24} />
            {t(said ? "pitchAgain" : "pitchButton")}
          </Button>
          {!told && <Button look="link" onClick={skip}>{t("pitchSkip")}</Button>}
        </div>
      </div>
    </section>
  );
}
