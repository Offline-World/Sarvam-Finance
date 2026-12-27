"use client";

import { useSyncExternalStore } from "react";
import type { TextKey } from "@/i18n";
import { DEFAULT_THEME, LIGHT_THEME, THEME_KEY, themes, type Theme } from "./theme-names";
import { Select } from "./ui";
import { useApp } from "./use-app";

const names: Record<Theme, TextKey> = {
  station: "themeStation",
  midnight: "themeMidnight",
  neon: "themeNeon",
  forest: "themeForest",
  sky: "themeSky",
  coral: "themeCoral",
  cherry: "themeCherry",
};

function subscribe(listener: () => void) {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

function setTheme(theme: string) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // The choice then lasts until the page is closed.
  }
}

export function ThemePicker() {
  const view = useApp();
  const theme = useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.theme,
    () => DEFAULT_THEME,
  );
  if (!view) return null;
  const options = themes.map((name) => ({
    value: name,
    label: (
      <span className="theme-name">
        <i data-swatch={name} />
        {view.t(names[name])}
        <small>{view.t(name === LIGHT_THEME ? "themeLight" : "themeDark")}</small>
      </span>
    ),
  }));
  return (
    <Select
      ariaLabel={view.t("colours")}
      options={options}
      value={theme}
      onChange={setTheme}
      align="right"
      menuWidth={250}
    />
  );
}
