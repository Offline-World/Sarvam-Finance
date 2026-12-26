import { formatDate, formatMoney } from "./format";
import { LANGUAGE_NAMES, type Language } from "./languages";
import type { FinanceFacts } from "../agent/tools";

const address: Record<Language, string> = {
  en: "you", hi: "आप", te: "మీరు", ta: "நீங்கள்", kn: "ನೀವು", ml: "നിങ്ങൾ",
  mr: "तुम्ही", bn: "আপনি", gu: "તમે", pa: "ਤੁਸੀਂ", or: "ଆପଣ",
};

export function replyStyle(language: Language) {
  const style = language === "te"
    ? 'Use everyday spoken Telugu, avoiding bookish Telugu. Keep familiar words like ఫోన్, బ్యాలెన్స్ and EMI. Say "ఈరోజు మీరు … వరకు ఖర్చు చేయొచ్చు."'
    : "Use familiar everyday vocabulary and natural, concise phrasing. Keep common terms like EMI.";
  return `Write user-facing messages in ${LANGUAGE_NAMES[language]} using respectful "${address[language]}". ${style} Format supplied amounts like ₹9,780 or -₹18,560 and dates like ${formatDate("2027-02-05", language)}. These are style examples only. Use the original JSON keys and ISO dates in tool arguments.`;
}

const labels = {
  netPay: ["Net pay", "हाथ में मिली सैलरी", "చేతికి వచ్చిన జీతం"],
  grossPay: ["Gross pay", "ग्रॉस सैलरी", "గ్రాస్ జీతం"],
  basic: ["Basic pay", "बेसिक सैलरी", "బేసిక్ జీతం"],
  totalDeductions: ["Total deductions", "कुल कटौती", "మొత్తం కటింగ్స్"],
  hra: ["HRA", "HRA", "HRA"], tds: ["TDS", "TDS", "TDS"],
  epf_employee: ["Employee EPF", "आपका EPF", "మీ EPF"],
  professional_tax: ["Professional tax", "प्रोफेशनल टैक्स", "ప్రొఫెషనల్ ట్యాక్స్"],
};

export function payslipAnswer(facts: FinanceFacts<"search_documents">, language: Language) {
  const amount = formatMoney(facts.amount, language);
  const [en, hi, te] = labels[facts.field];
  const source = `${facts.title} · p. ${facts.page}`;
  if (language === "te") return `మీ పే స్లిప్‌లో ${te} ${amount}. (${source})`;
  if (language === "hi") return `आपकी पे स्लिप में ${hi} ${amount} है। (${source})`;
  const summaries = {
    en: `Your payslip shows ${en} of ${amount}.`,
    ta: `உங்கள் சம்பளச் சீட்டில் ${en} ${amount}.`,
    kn: `ನಿಮ್ಮ ಸಂಬಳದ ಚೀಟಿಯಲ್ಲಿ ${en} ${amount}.`,
    ml: `നിങ്ങളുടെ പേ സ്ലിപ്പിൽ ${en} ${amount} ആണ്.`,
    mr: `तुमच्या पगाराच्या स्लिपमध्ये ${en} ${amount} आहे.`,
    bn: `আপনার পে স্লিপে ${en} ${amount}।`,
    gu: `તમારી પગાર સ્લિપમાં ${en} ${amount} છે.`,
    pa: `ਤੁਹਾਡੀ ਤਨਖ਼ਾਹ ਸਲਿੱਪ ਵਿੱਚ ${en} ${amount} ਹੈ।`,
    or: `ଆପଣଙ୍କ ଦରମା ସ୍ଲିପ୍‌ରେ ${en} ${amount}।`,
  };
  return `${summaries[language]} (${source})`;
}

export function noDocument(language: Language) {
  const messages: Record<Language, string> = {
    en: "I couldn’t find that in the confirmed sample payslip.",
    te: "మీరు అడిగిన వివరాలు కన్ఫర్మ్ చేసిన శాంపిల్ పే స్లిప్‌లో కనిపించలేదు.",
    hi: "पुष्टि की गई सैंपल पे स्लिप में यह जानकारी नहीं मिली।",
    ta: "உறுதிசெய்த மாதிரி சம்பளச் சீட்டில் இந்த விவரம் கிடைக்கவில்லை.",
    kn: "ದೃಢಪಡಿಸಿದ ಮಾದರಿ ಸಂಬಳದ ಚೀಟಿಯಲ್ಲಿ ಈ ಮಾಹಿತಿ ಸಿಗಲಿಲ್ಲ.",
    ml: "സ്ഥിരീകരിച്ച മാതൃകാ പേ സ്ലിപ്പിൽ ഈ വിവരം കണ്ടെത്താനായില്ല.",
    mr: "पुष्टी केलेल्या नमुना पगार स्लिपमध्ये ही माहिती सापडली नाही.",
    bn: "নিশ্চিত করা নমুনা পে স্লিপে এই তথ্য পাওয়া যায়নি।",
    gu: "પુષ્ટિ કરેલી નમૂનાની પગાર સ્લિપમાં આ માહિતી મળી નથી.",
    pa: "ਪੁਸ਼ਟੀ ਕੀਤੀ ਨਮੂਨਾ ਤਨਖ਼ਾਹ ਸਲਿੱਪ ਵਿੱਚ ਇਹ ਜਾਣਕਾਰੀ ਨਹੀਂ ਮਿਲੀ।",
    or: "ନିଶ୍ଚିତ ହୋଇଥିବା ନମୁନା ଦରମା ସ୍ଲିପ୍‌ରେ ଏହି ତଥ୍ୟ ମିଳିଲା ନାହିଁ।",
  };
  return messages[language];
}
