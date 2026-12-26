import "server-only";
import { formatDate, formatMoney } from "../i18n/format";
import type { Language } from "../i18n/languages";
import { translate } from "../i18n/translate";

export interface SavedAnswer {
  answer: string;
  language: Language;
}

/**
 * Stand-in until the backend can look up one of the signed-in user's turns by its id.
 * Knows only "sample-en", "sample-hi" and "sample-te".
 */
export async function loadAnswer(turnId: string): Promise<SavedAnswer | null> {
  const language = (["en", "hi", "te"] as const).find((code) => turnId === `sample-${code}`);
  if (!language) return null;
  const spare = translate(language, "answer.spareToday", { amount: formatMoney(9_780, language) });
  const dip = {
    en: `If you buy the phone, your balance falls to ${formatMoney(-18_560, language)} on ${formatDate("2027-02-05", language)}.`,
    hi: `फ़ोन खरीदने पर ${formatDate("2027-02-05", language)} को आपका बैलेंस ${formatMoney(-18_560, language)} हो जाएगा।`,
    te: `కానీ ఒకవేళ ఫోన్ కొంటే మాత్రం, ${formatDate("2027-02-05", language)} రోజు మీ బ్యాలెన్స్ ${formatMoney(-18_560, language)}కి పడిపోతుంది.`,
  }[language];
  return { language, answer: `${spare} ${dip}` };
}
