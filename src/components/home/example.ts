import type { Language } from "@/i18n";
import type { PurchaseRequest } from "@/lib/money/purchase";
import { PHONE_ON, PHONE_PRICE } from "./board-rows";

/**
 * One question answered ahead of time, for when there is no microphone or the AI is off. The words match the
 * recordings in public/voice, so changing one means recording it again. A test checks the figures against the engine.
 */
export const EXAMPLE_REQUEST: PurchaseRequest = { price: PHONE_PRICE, payOn: PHONE_ON };

type Recorded = Extract<Language, "en" | "hi" | "te">;

export const EXAMPLES: Record<Recorded, { question: string; answer: string }> = {
  en: {
    question: "What if I buy a ₹40,000 phone on 3 February?",
    answer: "It’s safe on 3 February, but your laptop and your car both come 61 days later. Wait until 2 October 2027, and neither one moves.",
  },
  hi: {
    question: "अगर मैं 3 फ़रवरी को ₹40,000 का फ़ोन लूँ तो?",
    answer: "3 फ़रवरी को लेना ठीक है, लेकिन लैपटॉप और कार, दोनों लक्ष्य 61 दिन देर से पूरे होंगे। 2 अक्टूबर 2027 तक रुकें, तो किसी लक्ष्य में देर नहीं होगी।",
  },
  te: {
    question: "ఫిబ్రవరి 3న ₹40,000 ఫోన్ కొంటే ఎలా ఉంటుంది?",
    answer: "ఫిబ్రవరి 3న కొనొచ్చు. కానీ ల్యాప్‌టాప్, కారు టార్గెట్లు రెండూ 61 రోజులు ఆలస్యం అవుతాయి. అక్టోబర్ 2, 2027 వరకు ఆగితే, ఏ టార్గెట్ ఆలస్యం కాదు.",
  },
};

/** The recording in the page's language, or the English one. */
export function exampleFor(language: Language): { language: Recorded; question: string; answer: string } {
  const spoken = language in EXAMPLES ? (language as Recorded) : "en";
  return { language: spoken, ...EXAMPLES[spoken] };
}
