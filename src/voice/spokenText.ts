import type { Language } from "../i18n/languages";

const MINUS: Record<Language, string> = {
  en: "minus", hi: "माइनस", te: "మైనస్", ta: "மைனஸ்", kn: "ಮೈನಸ್", ml: "മൈനസ്",
  mr: "मायनस", bn: "মাইনাস", gu: "માઇનસ", pa: "ਮਾਈਨਸ", or: "ମାଇନସ୍",
};

/** Words after an amount that turn రూపాయలు into రూపాయల, as in "9,780 రూపాయల వరకు". */
const TELUGU_LINK = /^\s+(వరకు|దాకా|కంటే|కోసం|లోపు|మేర|విలువ)/;

/** The answer as it should be read aloud. The text on screen stays as it was. */
export function spokenText(text: string, language: Language): string {
  // Sarvam skips the sign in "-₹18,560", which turns a shortfall into money the user has.
  const signed = text.replace(/[-−–]\s*₹\s*(?=\d)|₹\s*[-−–]\s*(?=\d)/g, `${MINUS[language]} ₹`);
  if (language !== "te") return signed;
  // Sarvam reads ₹ as "రూపీస్" in Telugu. An ending joined to the amount changes the word: ₹5,000కి, 5,000 రూపాయలకి.
  return addTeluguPauses(signed.replace(/₹\s*(\d[\d,]*(?:\.\d+)?)([\u0C00-\u0C7F])?/g, (match: string, amount: string, ending: string | undefined, at: number) => {
    if (ending) return `${amount} రూపాయల${ending}`;
    return `${amount} ${TELUGU_LINK.test(signed.slice(at + match.length)) ? "రూపాయల" : "రూపాయలు"}`;
  }));
}

/** Telugu voices run sentences together, so mark the places where a speaker would pause. */
function addTeluguPauses(text: string): string {
  return text
    .replace(/(^|[.!?]\s+)(కానీ|అయితే|కాబట్టి|అందుకే),?\s+/g, "$1$2... ")
    .replace(/(\sమాత్రం|\d\s+రోజు)\s+/g, "$1, ")
    .replace(/([^\s,.!?])\s+మైనస్\s/g, "$1, మైనస్ ");
}
