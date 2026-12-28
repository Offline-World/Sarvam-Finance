import {
  Anek_Bangla,
  Anek_Devanagari,
  Anek_Gujarati,
  Anek_Gurmukhi,
  Anek_Kannada,
  Anek_Latin,
  Anek_Malayalam,
  Anek_Odia,
  Anek_Tamil,
  Anek_Telugu,
  Khand,
} from "next/font/google";

/** One family, Anek, for English and the ten Indian scripts. The Indian ones load only when used. */
// latin-ext has the rupee sign. `subsets` only says what is preloaded: every other one still loads when a letter needs it.
const latin = Anek_Latin({ variable: "--font-latin", subsets: ["latin", "latin-ext"] });
const devanagari = Anek_Devanagari({
  variable: "--font-devanagari",
  subsets: ["devanagari"],
  preload: false,
});
const telugu = Anek_Telugu({ variable: "--font-telugu", subsets: ["telugu"], preload: false });
const tamil = Anek_Tamil({ variable: "--font-tamil", subsets: ["tamil"], preload: false });
const kannada = Anek_Kannada({ variable: "--font-kannada", subsets: ["kannada"], preload: false });
const malayalam = Anek_Malayalam({
  variable: "--font-malayalam",
  subsets: ["malayalam"],
  preload: false,
});
const bangla = Anek_Bangla({ variable: "--font-bangla", subsets: ["bengali"], preload: false });
const gujarati = Anek_Gujarati({ variable: "--font-gujarati", subsets: ["gujarati"], preload: false });
const gurmukhi = Anek_Gurmukhi({ variable: "--font-gurmukhi", subsets: ["gurmukhi"], preload: false });
const odia = Anek_Odia({ variable: "--font-odia", subsets: ["oriya"], preload: false });

/** The station's sign and board lettering. */
// Only the Latin is preloaded, so English pages don't fetch the Devanagari. Hindi titles still load it.
const display = Khand({ variable: "--font-display", subsets: ["latin"], weight: ["600", "700"] });

export const fontVariables = [
  display,
  latin,
  devanagari,
  telugu,
  tamil,
  kannada,
  malayalam,
  bangla,
  gujarati,
  gurmukhi,
  odia,
]
  .map((font) => font.variable)
  .join(" ");
