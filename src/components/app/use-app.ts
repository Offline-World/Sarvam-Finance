"use client";

import { useMemo } from "react";
import { formatDate, translate, type Language, type TextKey, type Values } from "@/i18n";
import type { ISODate } from "@/lib/money/dates";
import type { MoneyState } from "@/lib/money/types";
import { moneyState } from "./plan";
import { shownApp, withSampleNames } from "./sample-names";
import { useAppState, type AppState } from "./store";

export interface AppView {
  app: AppState;
  /** The numbers every page calculates from. */
  state: MoneyState;
  /** The same numbers with every name as it was saved. This is what a question sends to the AI. */
  savedState: MoneyState;
  language: Language;
  t: (key: TextKey, values?: Values) => string;
  date: (date: ISODate | null, options?: Intl.DateTimeFormatOptions) => string;
  /** "2 February", with the year when it isn't this one. */
  longDate: (date: ISODate) => string;
}

export function useApp(): AppView | null {
  const saved = useAppState();
  return useMemo(() => {
    if (!saved) return null;
    const { language } = saved;
    const app = shownApp(saved);
    const savedState = moneyState(saved);
    const state = saved.mode === "sample" ? withSampleNames(savedState, language) : savedState;
    const t: AppView["t"] = (key, values) => translate(language, key, values);
    return {
      app,
      state,
      savedState,
      language,
      t,
      date: (date, options) => (date ? formatDate(date, language, options) : t("never")),
      longDate: (date) =>
        formatDate(date, language, {
          day: "numeric",
          month: "long",
          year: date.slice(0, 4) === state.today.slice(0, 4) ? undefined : "numeric",
        }),
    };
  }, [saved]);
}
