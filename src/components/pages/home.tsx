"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatDate, formatMoney, languages, translate } from "@/i18n";
import { sampleState } from "@/lib/money/sample";
import { OwnNumbers } from "../app/own-numbers";
import { LanguagePicker } from "../app/shell";
import { todayInIndia, update } from "../app/store";
import { ThemePicker } from "../app/theme";
import { Button, Safety } from "../app/ui";
import { useApp, type AppView } from "../app/use-app";
import { MoneyStory } from "../ask/money-story";
import { optionName, optionReason, purchaseCards, type PurchaseCard } from "../ask/options";
import { purchaseStory } from "../ask/story";

const PHONE = { price: 40_000, emi: { months: 12, perMonth: 3_700, payToday: 0 } };

export function HomePage() {
  const view = useApp();
  const [editing, setEditing] = useState(false);
  // English until the browser's saved language is known, so the page is readable straight away.
  const language = view?.language ?? "en";
  const t: AppView["t"] = view?.t ?? ((key, values) => translate("en", key, values));

  return (
    <div className="home">
      <header className="home-top">
        <Link className="brand" href="/">
          Sarvam Finance
        </Link>
        <div className="top-tools">
          <LanguagePicker align="right" />
          <ThemePicker />
        </div>
      </header>
      <main>
        <section className="hero">
          <div className="hero-lead">
            <h1>{t("heroTitle")}</h1>
            <div>
              <p>{t("heroText")}</p>
              <div className="row">
                <Link className="button button-main" href="/today">
                  {t("try")}
                </Link>
                <Button disabled={!view} onClick={() => setEditing(true)}>
                  {t("own")}
                </Button>
              </div>
            </div>
          </div>
          {view ? <PhoneExample view={view} /> : <div className="placeholder" aria-hidden="true" />}
        </section>

        <section className="how">
          <h2>{t("howTitle")}</h2>
          <dl>
            {([1, 2, 3] as const).map((n) => (
              <div key={n}>
                <dt>{t(`how${n}`)}</dt>
                <dd>{t(`how${n}Text`)}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="home-languages">
          <div>
            <h2>{t("languagesTitle")}</h2>
            <p>{t("languagesText")}</p>
          </div>
          <ul>
            {languages.map(({ code, name }) => (
              <li key={code}>
                <button
                  type="button"
                  lang={code}
                  disabled={!view}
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
        </section>
      </main>
      <footer className="home-foot">
        <p>{t("footer")}</p>
        <nav aria-label={t("legal")}>
          <Link href="/privacy">Privacy</Link> <Link href="/terms">Terms</Link>
        </nav>
      </footer>
      {editing && <OwnNumbers onClose={() => setEditing(false)} />}
    </div>
  );
}

/** The question in the headline, answered by the real calculations on the sample person. */
function PhoneExample({ view }: { view: AppView }) {
  const { language, t } = view;
  const state = useMemo(() => sampleState(todayInIndia()), []);
  const cards = useMemo(() => purchaseCards(state, PHONE), [state]);
  const words: Pick<AppView, "t" | "date"> = {
    t,
    date: (date, options) => (date ? formatDate(date, language, options) : t("never")),
  };
  const [pick, setPick] = useState<string | null>(null);
  const chosen = cards.find((card) => card.kind === pick) ?? cards[0];
  return (
    <div className="example">
      <div className="example-answer" aria-live="polite">
        <p>“{t("heroQuestion")}”</p>
        <p className="verdict">{verdict(chosen, view)}</p>
        <p>{optionReason(chosen, view)}</p>
      </div>
      <div className="options" role="group" aria-label={t("ways")}>
        {cards.map((card) => (
          <button
            key={card.kind}
            type="button"
            className="option"
            aria-pressed={card === chosen}
            onClick={() => setPick(card.kind)}
          >
            <span>
              <b>{optionName(card, state, view)}</b>
              <small>{t("inTotal", { a: formatMoney(card.totalCost) })}</small>
            </span>
            <Safety safe={card.safe} t={t} />
          </button>
        ))}
      </div>
      <MoneyStory key={chosen.kind} story={purchaseStory(state, chosen, words)} view={view} />
      <p className="small">{t("sampleNote")}</p>
    </div>
  );
}

function verdict(card: PurchaseCard, { t, longDate }: AppView): string {
  if (card.kind === "payNow") return t(card.safe ? "yesToday" : "notToday");
  if (!card.safe) return t("noSafe");
  if (card.kind === "emi") return t("onEmi");
  return t("buyOn", { d: longDate(card.payments[0].date) });
}
