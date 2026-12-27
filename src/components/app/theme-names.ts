export const themes = ["station", "midnight", "neon", "forest", "sky", "coral", "cherry"] as const;
export type Theme = (typeof themes)[number];
/** The only light one; the rest are dark. */
export const LIGHT_THEME: Theme = "station";
export const DEFAULT_THEME: Theme = LIGHT_THEME;
export const THEME_KEY = "sarvam-finance-theme";

/** Runs before the page is painted, so a saved theme never flashes. */
export const themeScript = `try{var t=localStorage.getItem("${THEME_KEY}");if(${JSON.stringify(themes)}.includes(t))document.documentElement.dataset.theme=t}catch{}`;
