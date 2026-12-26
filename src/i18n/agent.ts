import { formatDate, formatMoney } from "./format";
import { TAX_FIGURES } from "../documents/payslip-figures";
import { LANGUAGE_NAMES, type Language } from "./languages";
import type { FinanceFacts } from "../agent/tools";

const address: Record<Language, string> = {
  en: "you", hi: "आप", te: "మీరు", ta: "நீங்கள்", kn: "ನೀವು", ml: "നിങ്ങൾ",
  mr: "तुम्ही", bn: "আপনি", gu: "તમે", pa: "ਤੁਸੀਂ", or: "ଆପଣ",
};

export function replyStyle(language: Language) {
  const style = language === "te"
    ? 'Use everyday spoken Telugu, avoiding bookish Telugu. Keep familiar words like ఫోన్, బ్యాలెన్స్ and EMI. Use the same words as the screens: టార్గెట్ for goal, మినిమమ్ బ్యాలెన్స్, ఎమర్జెన్సీ ఫండ్. Say "ఈరోజు మీరు … వరకు ఖర్చు చేయొచ్చు."'
    : `Use familiar everyday vocabulary and natural, concise phrasing. Keep common terms like EMI.${
      language === "hi" ? " Use the same words as the screens: लक्ष्य for goal, मिनिमम बैलेंस, इमरजेंसी फंड, सैलरी." : ""}`;
  return `Write user-facing messages in ${LANGUAGE_NAMES[language]} using respectful "${address[language]}". ${style} Format supplied amounts like ₹9,780 or -₹18,560 and dates like ${formatDate("2027-02-05", language)}. These are style examples only. Use the original JSON keys and ISO dates in tool arguments.`;
}

const labels = {
  netPay: ["Net pay", "हाथ में मिली सैलरी", "చేతికి వచ్చిన జీతం"],
  grossPay: ["Gross pay", "ग्रॉस सैलरी", "గ్రాస్ జీతం"],
  basic: ["Basic pay", "बेसिक सैलरी", "బేసిక్ జీతం"],
  totalDeductions: ["Total deductions", "कुल कटौती", "మొత్తం కటింగ్స్"],
  hra: ["HRA", "HRA", "HRA"], tds: ["TDS", "TDS", "TDS"],
  epf_employee: ["Employee EPF", "आपका EPF", "మీ EPF"],
  yearSalary: ["Gross salary for the year", "साल की ग्रॉस सैलरी", "ఏడాది గ్రాస్ జీతం"],
  otherIncome: ["Other income", "दूसरी आमदनी", "ఇతర ఆదాయం"],
  taxableIncome: ["Taxable income", "टैक्सेबल इनकम", "ట్యాక్సబుల్ ఆదాయం"],
  taxTotal: ["Total tax", "कुल टैक्स", "మొత్తం ట్యాక్స్"],
  taxPaid: ["Tax paid", "चुकाया हुआ टैक्स", "కట్టిన ట్యాక్స్"],
  refund: ["Tax refund", "टैक्स रिफंड", "ట్యాక్స్ రీఫండ్"],
  professional_tax: ["Professional tax", "प्रोफेशनल टैक्स", "ప్రొఫెషనల్ ట్యాక్స్"],
};

/** Where a figure was found, in each language: a payslip, or a tax return. */
const taxReturn: Record<Language, string> = {
  en: "tax return", hi: "आपके टैक्स रिटर्न में", te: "మీ ట్యాక్స్ రిటర్న్‌లో", ta: "உங்கள் வரி ரிட்டர்னில்",
  kn: "ನಿಮ್ಮ ತೆರಿಗೆ ರಿಟರ್ನ್‌ನಲ್ಲಿ", ml: "നിങ്ങളുടെ ടാക്സ് റിട്ടേണിൽ", mr: "तुमच्या टॅक्स रिटर्नमध्ये", bn: "আপনার ট্যাক্স রিটার্নে",
  gu: "તમારા ટેક્સ રિટર્નમાં", pa: "ਤੁਹਾਡੀ ਟੈਕਸ ਰਿਟਰਨ ਵਿੱਚ", or: "ଆପଣଙ୍କ ଟ୍ୟାକ୍ସ ରିଟର୍ଣ୍ଣରେ",
};
const payslip: Record<Language, string> = {
  en: "payslip", hi: "आपकी पे स्लिप में", te: "మీ పే స్లిప్‌లో", ta: "உங்கள் சம்பளச் சீட்டில்",
  kn: "ನಿಮ್ಮ ಸಂಬಳದ ಚೀಟಿಯಲ್ಲಿ", ml: "നിങ്ങളുടെ പേ സ്ലിപ്പിൽ", mr: "तुमच्या पगाराच्या स्लिपमध्ये", bn: "আপনার পে স্লিপে",
  gu: "તમારી પગાર સ્લિપમાં", pa: "ਤੁਹਾਡੀ ਤਨਖ਼ਾਹ ਸਲਿੱਪ ਵਿੱਚ", or: "ଆପଣଙ୍କ ଦରମା ସ୍ଲିପ୍‌ରେ",
};

export function payslipAnswer(facts: FinanceFacts<"search_documents">, language: Language) {
  const amount = formatMoney(facts.amount, language);
  const [en, hi, te] = labels[facts.field];
  const source = facts.title;
  const where = (TAX_FIGURES.some((name) => name === facts.field) ? taxReturn : payslip)[language];
  if (language === "te") return `${where} ${te} ${amount}. (${source})`;
  if (language === "hi") return `${where} ${hi} ${amount} है। (${source})`;
  const summaries = {
    en: `Your ${where} shows ${en} of ${amount}.`,
    ta: `${where} ${en} ${amount}.`,
    kn: `${where} ${en} ${amount}.`,
    ml: `${where} ${en} ${amount} ആണ്.`,
    mr: `${where} ${en} ${amount} आहे.`,
    bn: `${where} ${en} ${amount}।`,
    gu: `${where} ${en} ${amount} છે.`,
    pa: `${where} ${en} ${amount} ਹੈ।`,
    or: `${where} ${en} ${amount}।`,
  };
  return `${summaries[language]} (${source})`;
}

export function noDocument(language: Language) {
  const messages: Record<Language, string> = {
    en: "I couldn’t find that in the papers you confirmed.",
    te: "మీరు అడిగిన వివరాలు కన్ఫర్మ్ చేసిన పత్రాల్లో కనిపించలేదు.",
    hi: "पुष्टि किए गए काग़ज़ात में यह जानकारी नहीं मिली।",
    ta: "உறுதிசெய்த சம்பளச் சீட்டில் இந்த விவரம் கிடைக்கவில்லை.",
    kn: "ದೃಢಪಡಿಸಿದ ಸಂಬಳದ ಚೀಟಿಯಲ್ಲಿ ಈ ಮಾಹಿತಿ ಸಿಗಲಿಲ್ಲ.",
    ml: "സ്ഥിരീകരിച്ച പേ സ്ലിപ്പിൽ ഈ വിവരം കണ്ടെത്താനായില്ല.",
    mr: "पुष्टी केलेल्या पगार स्लिपमध्ये ही माहिती सापडली नाही.",
    bn: "নিশ্চিত করা পে স্লিপে এই তথ্য পাওয়া যায়নি।",
    gu: "પુષ્ટિ કરેલી પગાર સ્લિપમાં આ માહિતી મળી નથી.",
    pa: "ਪੁਸ਼ਟੀ ਕੀਤੀ ਤਨਖ਼ਾਹ ਸਲਿੱਪ ਵਿੱਚ ਇਹ ਜਾਣਕਾਰੀ ਨਹੀਂ ਮਿਲੀ।",
    or: "ନିଶ୍ଚିତ ହୋଇଥିବା ଦରମା ସ୍ଲିପ୍‌ରେ ଏହି ତଥ୍ୟ ମିଳିଲା ନାହିଁ।",
  };
  return messages[language];
}

const clarifications = {
  "plan_break.date": {
    en: "I can only work out payments made today. How much would you pay today?",
    hi: "मैं सिर्फ़ आज के पेमेंट का हिसाब लगा सकता हूँ। आज आपको कितना देना होगा?",
    te: "ఈరోజు చేసే పేమెంట్ల లెక్క మాత్రమే చెప్పగలను. ఈరోజు ఎంత కట్టాలి?",
  },
  "draft_expense.date": {
    en: "That date hasn’t come yet. When did you pay?",
    hi: "यह तारीख अभी आई नहीं है। आपने पेमेंट कब किया?",
    te: "ఆ తేదీ ఇంకా రాలేదు. మీరు ఎప్పుడు కట్టారు?",
  },
  takeHome: {
    en: "Add your monthly pay in Plan first. It’s needed to work this out.",
    hi: "पहले प्लान में अपनी महीने की सैलरी जोड़ें। हिसाब के लिए वह चाहिए।",
    te: "ముందు ప్లాన్‌లో మీ నెల జీతం చేర్చండి. లెక్క చెప్పడానికి అది కావాలి.",
  },
  cheaperPrice: {
    en: "The cheaper one has to cost less than the first. What are the two prices?",
    hi: "सस्ते वाले की कीमत पहले से कम होनी चाहिए। दोनों की कीमत क्या है?",
    te: "చవకైనదాని ధర మొదటిదాని కంటే తక్కువ ఉండాలి. రెండిటి ధరలు ఎంత?",
  },
  emi: {
    en: "Those EMI payments add up to less than the price. What are the down payment, EMI amount and number of months?",
    hi: "ये EMI मिलाकर कीमत से कम हैं। डाउन पेमेंट, EMI की रकम और महीने कितने हैं?",
    te: "ఈ EMIలన్నీ కలిపినా ధర కంటే తక్కువే. డౌన్ పేమెంట్, EMI, నెలలు ఎంతెంత?",
  },
  goalId: {
    en: "That goal isn’t in your plan. Which goal do you mean?",
    hi: "यह लक्ष्य आपके प्लान में नहीं है। आप किस लक्ष्य की बात कर रहे हैं?",
    te: "ఆ టార్గెట్ మీ ప్లాన్‌లో లేదు. మీరు ఏ టార్గెట్ గురించి అడుగుతున్నారు?",
  },
} satisfies Record<string, Record<"en" | "hi" | "te", string>>;

/** What to ask when a tool needs something else. Other languages show English until they are translated. */
export function clarification(tool: string, field: string | undefined, language: Language): string | undefined {
  const entries: Partial<Record<string, Partial<Record<Language, string>>>> = clarifications;
  const words = entries[`${tool}.${field}`] ?? entries[field ?? ""];
  return words && (words[language] ?? words.en);
}
