import type { ShownRole } from "../lib/money/roles";
import type { Language } from "./languages";

const me: Record<Language, string[]> = {
  "en": [
    "Can I buy a ₹40,000 phone? The EMI is ₹3,700 for 12 months",
    "My father is in hospital. I need ₹20,000 today",
    "Where can I save?",
    "Will I be okay next month?",
    "I spent ₹320 on dinner yesterday",
    "What is my basic pay?"
  ],
  "hi": [
    "क्या मैं 40,000 का फ़ोन खरीद सकता हूँ?",
    "पिताजी अस्पताल में हैं। आज 20,000 चाहिए",
    "मैं कहाँ बचत कर सकता हूँ?",
    "क्या अगले महीने सब ठीक रहेगा?",
    "कल खाने पर 320 खर्च हुए",
    "मेरी बेसिक सैलरी कितनी है?"
  ],
  "te": [
    "నలభై వేల ఫోన్ కొనొచ్చా? EMI నెలకు 3,700, 12 నెలలు",
    "నాన్న ఆసుపత్రిలో ఉన్నారు. ఈరోజు 20,000 కావాలి",
    "నేను ఎక్కడ పొదుపు చేయగలను?",
    "వచ్చే నెల ఇబ్బంది ఉండదా?",
    "నిన్న భోజనానికి 320 ఖర్చు అయింది",
    "నా బేసిక్ పే ఎంత?"
  ],
  "ta": [
    "40,000 ரூபாய் போன் வாங்கலாமா?"
  ],
  "kn": [
    "40,000 ರೂಪಾಯಿ ಫೋನ್ ಖರೀದಿಸಬಹುದೇ?"
  ],
  "ml": [
    "40,000 രൂപയുടെ ഫോൺ വാങ്ങാമോ?"
  ],
  "mr": [
    "मी 40,000 चा फोन खरेदी करू का?"
  ],
  "bn": [
    "আমি কি 40,000 টাকার ফোন কিনতে পারি?"
  ],
  "gu": [
    "હું 40,000નો ફોન ખરીદી શકું?"
  ],
  "pa": [
    "ਕੀ ਮੈਂ 40,000 ਦਾ ਫ਼ੋਨ ਖਰੀਦ ਸਕਦਾ ਹਾਂ?"
  ],
  "or": [
    "ମୁଁ 40,000 ଟଙ୍କାର ଫୋନ୍ କିଣିପାରିବି କି?"
  ]
};

type Questions = Partial<Record<Language, string[]>> & { en: string[] };

// A rider and a shop have no goals, reserve or payslips, so nothing here asks about them.
const delivery: Questions = {
  en: [
    "What if this week is slow?",
    "Can I buy something for ₹500 today?",
    "Will I have enough for rent and my bike EMI?",
    "When will money be tightest?",
    "How much can I spend today?",
    "I spent ₹200 on petrol today",
  ],
  hi: [
    "इस हफ़्ते कम काम मिला तो?",
    "क्या आज ₹500 की कोई चीज़ खरीद सकता हूँ?",
    "क्या किराया और बाइक की EMI निकल जाएगी?",
    "पैसों की सबसे ज़्यादा तंगी कब होगी?",
    "आज मैं कितना खर्च कर सकता हूँ?",
    "आज पेट्रोल पर ₹200 खर्च हुए",
  ],
  te: [
    "ఈ వారం పని తగ్గితే?",
    "ఈరోజు ₹500 పెట్టి ఏదైనా కొనొచ్చా?",
    "అద్దెకి, బైక్ EMIకి డబ్బు సరిపోతుందా?",
    "డబ్బు బాగా తక్కువ ఉండే రోజు ఎప్పుడు?",
    "ఈరోజు నేను ఎంత ఖర్చు చేయొచ్చు?",
    "ఈరోజు పెట్రోల్‌కి ₹200 ఖర్చు అయింది",
  ],
};

const business: Questions = {
  en: [
    "Can I pay everyone Friday?",
    "Does payroll clear if the buyer pays Monday?",
    "What can I pay the supplier now?",
    "What if the buyer pays Thursday?",
    "Which payment is still on hold?",
    "What payments are coming up?",
  ],
  hi: [
    "क्या शुक्रवार को सबको पैसे दे पाऊँगा?",
    "ग्राहक सोमवार को पैसे दे, तो क्या सैलरी निकल जाएगी?",
    "अभी सप्लायर को कितना दे सकता हूँ?",
    "ग्राहक गुरुवार को पैसे दे तो?",
    "कौन सा पेमेंट अभी अटका है?",
    "आगे कौन-कौन से पेमेंट हैं?",
  ],
  te: [
    "శుక్రవారం అందరికీ డబ్బు ఇవ్వగలనా?",
    "కస్టమర్ సోమవారం కడితే, జీతాలు ఇవ్వగలనా?",
    "ఇప్పుడు సప్లయర్‌కి ఎంత కట్టగలను?",
    "కస్టమర్ గురువారం కడితే?",
    "ఏ పేమెంట్ ఇంకా ఆగి ఉంది?",
    "త్వరలో ఏ పేమెంట్లు ఉన్నాయి?",
  ],
};

const byRole: Record<ShownRole, Questions> = { me, delivery, business };

/** Example questions a person can tap. A language with one question or none is filled up from English. */
export function sampleQuestions(role: ShownRole, language: Language): string[] {
  const { en, [language]: own = [] } = byRole[role];
  return own.length > 1 ? own : [...own, ...en.slice(own.length)];
}
