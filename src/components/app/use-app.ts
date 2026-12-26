"use client";

import { useMemo } from "react";
import { formatDate, translate, type Language, type TextKey, type Values } from "@/i18n";
import { daysBetween, type ISODate } from "@/lib/money/dates";
import type { MoneyState } from "@/lib/money/types";
import { moneyState } from "./plan";
import { useAppState, type AppState } from "./store";

export interface AppView {
  app: AppState;
  /** The numbers every page calculates from. */
  state: MoneyState;
  language: Language;
  t: (key: TextKey, values?: Values) => string;
  date: (date: ISODate | null, options?: Intl.DateTimeFormatOptions) => string;
  /** "2 February", with the year only when it's far away. */
  longDate: (date: ISODate) => string;
}

export function useApp(): AppView | null {
  const app = useAppState();
  return useMemo(() => {
    if (!app) return null;
    const { language } = app;
    const state = moneyState(app);
    const t: AppView["t"] = (key, values) => translate(language, key, values);
    return {
      app,
      state,
      language,
      t,
      date: (date, options) => (date ? formatDate(date, language, options) : t("never")),
      longDate: (date) =>
        formatDate(date, language, {
          day: "numeric",
          month: "long",
          year: Math.abs(daysBetween(state.today, date)) < 330 ? undefined : "numeric",
        }),
    };
  }, [app]);
}
