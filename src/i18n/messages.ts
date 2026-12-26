import type { Language } from "./languages";

/** English is the full list. A key must be here before any other language can use it. */
const en = {
  "word.balance": "Balance",
  "word.salary": "Salary",
  "word.inHandSalary": "In-hand salary",
  "word.emi": "EMI",
  "word.savings": "Savings",
  "word.goal": "Goal",
  "word.reserve": "Emergency reserve",
  "word.spare": "Spare money",
  "word.minimumBalance": "Minimum balance",
  "word.bill": "Bill",
  "word.expense": "Expense",
  "word.dueDate": "Due date",
  "word.safe": "Safe",
  "word.shortfall": "Shortfall",
  "word.delay": "Delay",

  "action.save": "Save",
  "action.cancel": "Cancel",
  "action.confirm": "Confirm",
  "action.edit": "Edit",
  "action.delete": "Delete",
  "action.retry": "Try again",
  "action.send": "Send",
  "action.speak": "Tap to speak",
  "action.stop": "Stop",
  "action.listen": "Listen to the answer",
  "action.changeLanguage": "Change language",

  "status.understanding": "Understanding your question…",
  "status.calculating": "Calculating…",
  "status.writing": "Writing the answer…",
  "status.listening": "Listening…",
  "status.checkText": "Check the text before sending",

  "error.general": "Something went wrong. Please try again.",
  "error.offline": "You're offline. Check your internet connection.",
  "error.dataUnavailable": "Your data can't be loaded right now.",
  "error.tooManyRequests": "Too many requests. Please try again in a little while.",
  "error.notHeard": "We couldn't hear that. Please try again or type your question.",
  "error.microphoneBlocked": "Please allow the microphone, or type your question.",

  "answer.spareToday": "You can safely spend {amount} today.",
  "answer.goalLate.one": "Your {goal} goal will be {days} day late.",
  "answer.goalLate.other": "Your {goal} goal will be {days} days late.",
};

export type MessageKey = keyof typeof en;
export type Messages = Record<MessageKey, string>;

const hi: Messages = {
  "word.balance": "बैलेंस",
  "word.salary": "सैलरी",
  "word.inHandSalary": "इन-हैंड सैलरी",
  "word.emi": "EMI",
  "word.savings": "बचत",
  "word.goal": "लक्ष्य",
  "word.reserve": "इमरजेंसी फंड",
  "word.spare": "खर्च के लिए बचा पैसा",
  "word.minimumBalance": "मिनिमम बैलेंस",
  "word.bill": "बिल",
  "word.expense": "खर्च",
  "word.dueDate": "आखिरी तारीख",
  "word.safe": "सुरक्षित",
  "word.shortfall": "पैसों की कमी",
  "word.delay": "देरी",

  "action.save": "सेव करें",
  "action.cancel": "रद्द करें",
  "action.confirm": "पुष्टि करें",
  "action.edit": "बदलें",
  "action.delete": "हटाएं",
  "action.retry": "फिर से कोशिश करें",
  "action.send": "भेजें",
  "action.speak": "बोलने के लिए टैप करें",
  "action.stop": "रोकें",
  "action.listen": "जवाब सुनें",
  "action.changeLanguage": "भाषा बदलें",

  "status.understanding": "आपका सवाल समझ रहे हैं…",
  "status.calculating": "हिसाब लगा रहे हैं…",
  "status.writing": "जवाब लिख रहे हैं…",
  "status.listening": "सुन रहे हैं…",
  "status.checkText": "भेजने से पहले लिखा हुआ जांच लें",

  "error.general": "कुछ गड़बड़ हो गई। कृपया फिर से कोशिश करें।",
  "error.offline": "इंटरनेट नहीं चल रहा है। अपना कनेक्शन जांचें।",
  "error.dataUnavailable": "आपकी जानकारी अभी लोड नहीं हो पा रही है।",
  "error.tooManyRequests": "बहुत ज़्यादा सवाल आ गए हैं। कृपया थोड़ी देर बाद कोशिश करें।",
  "error.notHeard": "आपकी आवाज़ सुनाई नहीं दी। फिर से बोलें या सवाल लिखें।",
  "error.microphoneBlocked": "कृपया माइक की अनुमति दें, या अपना सवाल लिखें।",

  "answer.spareToday": "आप आज {amount} तक आराम से खर्च कर सकते हैं।",
  "answer.goalLate.one": "आपका {goal} का लक्ष्य {days} दिन देर से पूरा होगा।",
  "answer.goalLate.other": "आपका {goal} का लक्ष्य {days} दिन देर से पूरा होगा।",
};

const te: Messages = {
  "word.balance": "బ్యాలెన్స్",
  "word.salary": "జీతం",
  "word.inHandSalary": "చేతికి వచ్చే జీతం",
  "word.emi": "EMI",
  "word.savings": "పొదుపు",
  "word.goal": "లక్ష్యం",
  "word.reserve": "ఎమర్జెన్సీ ఫండ్",
  "word.spare": "ఖర్చుకు మిగిలిన డబ్బు",
  "word.minimumBalance": "మినిమమ్ బ్యాలెన్స్",
  "word.bill": "బిల్లు",
  "word.expense": "ఖర్చు",
  "word.dueDate": "చివరి తేదీ",
  "word.safe": "సురక్షితం",
  "word.shortfall": "డబ్బు కొరత",
  "word.delay": "ఆలస్యం",

  "action.save": "సేవ్ చేయండి",
  "action.cancel": "రద్దు చేయండి",
  "action.confirm": "నిర్ధారించండి",
  "action.edit": "మార్చండి",
  "action.delete": "తొలగించండి",
  "action.retry": "మళ్లీ ప్రయత్నించండి",
  "action.send": "పంపండి",
  "action.speak": "మాట్లాడటానికి నొక్కండి",
  "action.stop": "ఆపండి",
  "action.listen": "సమాధానం వినండి",
  "action.changeLanguage": "భాష మార్చండి",

  "status.understanding": "మీ ప్రశ్నను అర్థం చేసుకుంటున్నాం…",
  "status.calculating": "లెక్కిస్తున్నాం…",
  "status.writing": "సమాధానం రాస్తున్నాం…",
  "status.listening": "వింటున్నాం…",
  "status.checkText": "పంపే ముందు రాసినది సరిచూసుకోండి",

  "error.general": "ఏదో పొరపాటు జరిగింది. దయచేసి మళ్లీ ప్రయత్నించండి.",
  "error.offline": "ఇంటర్నెట్ లేదు. మీ కనెక్షన్ చూసుకోండి.",
  "error.dataUnavailable": "మీ వివరాలు ఇప్పుడు లోడ్ కావడం లేదు.",
  "error.tooManyRequests": "చాలా ఎక్కువ ప్రశ్నలు వచ్చాయి. దయచేసి కాసేపటి తర్వాత ప్రయత్నించండి.",
  "error.notHeard": "మీ మాట వినిపించలేదు. మళ్లీ చెప్పండి లేదా మీ ప్రశ్నను టైప్ చేయండి.",
  "error.microphoneBlocked": "దయచేసి మైక్‌కు అనుమతి ఇవ్వండి, లేదా మీ ప్రశ్నను టైప్ చేయండి.",

  "answer.spareToday": "మీరు ఈరోజు {amount} వరకు నిశ్చింతగా ఖర్చు చేయవచ్చు.",
  "answer.goalLate.one": "మీ {goal} లక్ష్యం {days} రోజు ఆలస్యంగా పూర్తవుతుంది.",
  "answer.goalLate.other": "మీ {goal} లక్ష్యం {days} రోజులు ఆలస్యంగా పూర్తవుతుంది.",
};

/** Languages missing here, or missing a key, show English. */
export const MESSAGES: { en: Messages } & Partial<Record<Language, Partial<Messages>>> = { en, hi, te };
