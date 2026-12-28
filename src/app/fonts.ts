import { Google_Sans } from "next/font/google";
import localFont from "next/font/local";

/**
 * One family, Google Sans, for every language. English, Hindi and Telugu come from files here, because only a local
 * font can be resized: `size-adjust` keeps the letters the size the page was laid out for. The rupee sign is in latin.woff2.
 */
// next/font reads these calls before any code runs, so every value is written out in place.
const latin = localFont({
  variable: "--font-latin",
  src: "./google-sans/latin.woff2",
  weight: "400 600",
  declarations: [{ prop: "size-adjust", value: "95%" }],
});
const devanagari = localFont({
  variable: "--font-devanagari",
  src: "./google-sans/devanagari.woff2",
  weight: "400 600",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "size-adjust", value: "95%" },
    { prop: "unicode-range", value: "U+0900-097F, U+1CD0-1CF9, U+200C-200D, U+25CC, U+A830-A839, U+A8E0-A8FF" },
  ],
});
// Its Telugu letters are large and light, so they are set smaller and may go bolder. Titles use them too.
const telugu = localFont({
  variable: "--font-telugu",
  src: "./google-sans/telugu.woff2",
  weight: "400 700",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "size-adjust", value: "88%" },
    { prop: "unicode-range", value: "U+0C00-0C7F, U+200C-200D, U+25CC" },
  ],
});

/** Titles and big amounts: always medium, whatever weight they ask for. `font-synthesis-weight` stops a fake bold. */
const display = localFont({
  variable: "--font-display",
  src: "./google-sans/latin.woff2",
  weight: "500",
  declarations: [{ prop: "size-adjust", value: "82%" }],
});
const displayDevanagari = localFont({
  variable: "--font-display-devanagari",
  src: "./google-sans/devanagari.woff2",
  weight: "500",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "size-adjust", value: "82%" },
    { prop: "unicode-range", value: "U+0900-097F, U+1CD0-1CF9, U+200C-200D, U+25CC, U+A830-A839, U+A8E0-A8FF" },
  ],
});

/** The other scripts people can ask in. Each one loads only when a letter needs it. */
const others = Google_Sans({ variable: "--font-others", weight: "variable", preload: false, adjustFontFallback: false });

export const fontVariables = [latin, devanagari, telugu, display, displayDevanagari, others]
  .map((font) => font.variable)
  .join(" ");
