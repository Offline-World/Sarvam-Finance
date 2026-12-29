"use client";

import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import { inOwnScript, type Language } from "@/i18n";
import en from "@/i18n/legal/en.json";
import { Brand } from "../app/brand";
import { useApp } from "../app/use-app";
import { useTitle } from "../app/use-title";
import "../app/nav.css";

type Legal = typeof en;

/** Fetched when they are read, like the rest of a language's words. */
const others: Record<Exclude<Language, "en">, () => Promise<{ default: Legal }>> = {
  hi: () => import("@/i18n/legal/hi.json"),
  te: () => import("@/i18n/legal/te.json"),
  ta: () => import("@/i18n/legal/ta.json"),
  kn: () => import("@/i18n/legal/kn.json"),
  ml: () => import("@/i18n/legal/ml.json"),
  mr: () => import("@/i18n/legal/mr.json"),
  bn: () => import("@/i18n/legal/bn.json"),
  gu: () => import("@/i18n/legal/gu.json"),
  pa: () => import("@/i18n/legal/pa.json"),
  or: () => import("@/i18n/legal/or.json"),
};

/** Privacy or Terms in the person's language, and in English until its words are here. */
export function LegalPage({ page }: { page: "privacy" | "terms" }) {
  const { t, language } = useApp();
  const [found, setFound] = useState<{ language: Language; words: Legal } | null>(null);
  useEffect(() => {
    if (language === "en") return;
    let gone = false;
    others[language]()
      .then(({ default: words }) => {
        if (!gone) setFound({ language, words });
      })
      .catch((error) => console.warn(`The ${language} words of this page couldn't be fetched`, error));
    return () => {
      gone = true;
    };
  }, [language]);
  useTitle(t(page), language);

  const translated = found?.language === language ? found.words : null;
  // The words are English until then, so a screen reader is told so.
  const shown = translated ? language : "en";
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const buttons: Record<string, string> = { listen: t("listen"), restart: t("sampleRestart"), safe: t("safe"), paid: t("paidThis") };
  const fill = (text: string) => inOwnScript(text, shown).replace(/\{(\w+)\}/g, (_, name: string) => buttons[name]);
  return (
    <>
      <header className="top">
        <Brand />
        <Link href="/today">{t("backToApp")}</Link>
      </header>
      <main className="article">
        <h1>{t(page)}</h1>
        <div lang={shown}>
          {(translated ?? en)[page].map(({ heading, text }) => (
            <Fragment key={heading}>
              <h2>{fill(heading)}</h2>
              {text.map((one) => <p key={one}>{fill(one)}</p>)}
            </Fragment>
          ))}
        </div>
      </main>
    </>
  );
}
