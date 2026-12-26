import {
  Anek_Bangla,
  Anek_Devanagari,
  Anek_Gujarati,
  Anek_Gurmukhi,
  Anek_Kannada,
  Anek_Malayalam,
  Anek_Odia,
  Anek_Tamil,
  Anek_Telugu,
  Geist,
  Hanken_Grotesk,
} from "next/font/google";

/** Hanken Grotesk for Latin, and the Anek family for the ten Indian scripts, which load only when used. */
const latin = Hanken_Grotesk({ variable: "--font-latin", subsets: ["latin", "latin-ext"] });
/** For the ₹ in very large, light numbers: Hanken Grotesk only has a heavy one. */
const rupee = Geist({ variable: "--font-rupee", subsets: ["latin-ext"] });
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

export const fontVariables = [
  rupee,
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
