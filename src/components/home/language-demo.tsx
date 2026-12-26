import { formatDate, languages, sampleQuestions, translate, type Language } from "@/i18n";
import { SAMPLE_TODAY, sampleState } from "@/lib/money/sample";
import { update } from "../app/store";
import { Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import { bestDay, PHONE } from "./year";

const buyDay = bestDay(sampleState(SAMPLE_TODAY), PHONE.price)!;

/** Choosing a language changes the app, and shows the same question and answer in it. */
export function LanguageDemo({ t, language, ready }: { t: AppView["t"]; language: Language; ready: boolean }) {
  const say = (key: "notToday" | "buyOn" | "listen", values?: { d: string }) => translate(language, key, values);
  return (
    <section className="language-demo panel is-padded">
      <div>
        <h2>{t("languagesTitle")}</h2>
        <p>{t("languagesText")}</p>
        <ul>
          {languages.map(({ code, name }) => (
            <li key={code}>
              <button
                type="button"
                lang={code}
                disabled={!ready}
                aria-pressed={code === language}
                onClick={() =>
                  update((draft) => {
                    draft.language = code;
                  })
                }
              >
                {name}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="language-talk" lang={language} aria-live="polite" key={language}>
        <p className="language-asked">{sampleQuestions[language][0]}</p>
        <p className="language-answer">
          <Icon name="ask" size={26} />
          <span>
            {say("notToday")}{" "}
            {say("buyOn", { d: formatDate(buyDay, language, { day: "numeric", month: "long", year: "numeric" }) })}
          </span>
        </p>
      </div>
    </section>
  );
}
