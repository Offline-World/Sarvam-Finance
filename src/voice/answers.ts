import "server-only";
import { formatDate, formatMoney } from "../i18n/format";
import type { Language } from "../i18n/languages";
import { translate } from "../i18n/translate";

export interface SavedAnswer {
  answer: string;
  language: Language;
}

// The local Next server can serve the two routes from different module bundles.
// Only sample replies live here. Production needs the backend's scoped turn store.
const runtime = globalThis as typeof globalThis & {
  sampleSpeech?: Map<string, SavedAnswer & { expires: number }>;
};
const answers = runtime.sampleSpeech ??= new Map();
const lifetime = 600_000;

export function speechSession(request: Request) {
  return /(?:^|;\s*)sampleVoice=([\da-f-]{36})(?:;|$)/i.exec(request.headers.get("cookie") ?? "")?.[1];
}

export function rememberAnswer(session: string, turnId: string, saved: SavedAnswer) {
  const now = Date.now();
  for (const [key, entry] of answers) {
    if (entry.expires <= now || answers.size >= 100) answers.delete(key);
    else break;
  }
  const key = session + ":" + turnId;
  answers.delete(key);
  answers.set(key, { ...saved, expires: now + lifetime });
}

export async function loadAnswer(turnId: string, session?: string): Promise<SavedAnswer | null> {
  const saved = session && answers.get(session + ":" + turnId);
  if (saved && saved.expires > Date.now()) return { answer: saved.answer, language: saved.language };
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
