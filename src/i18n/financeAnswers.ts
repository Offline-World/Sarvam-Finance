import type { FinanceFacts } from "../agent/tools";
import type { Dated } from "../lib/money/types";
import { dispatchCopy, slowWeekCopy, upcomingCopy } from "./dispatchAnswers";
import { formatDate, formatMoney } from "./format";
import type { Language } from "./languages";
import { translate } from "./translate";

const en = {
  dip: "Your balance could fall below the minimum to {amount} on {date}.",
  funded: "You could cover {funded} of {requested}.",
  missing: "You’d still need {amount}.",
  permission: "Using more savings needs your approval.",
  goal: "You’ve saved {amount} for {name}.",
  expected: "The projected completion date is {date}.",
  noDate: "There’s no completion date under your current plan.",
  gap: "On {date} you’d still be {amount} short.",
  noGoals: "You haven’t added a savings goal yet.",
  unsafe: "This plan would take your balance below the minimum.",
  save: "Cutting back on {name} could save you about {amount} a month.",
  noCuts: "There are no adjustable expenses in your plan.",
  purchase: "The total would be {amount}, with the first payment on {date}.",
  noOptions: "None of the options fit your limits.",
  pause: "The savings pause would last {months} months.",
  cuts: "This requires spending cuts.",
  goalMoney: "This uses {amount} from goal savings.",
  draft: "Please review the draft expense of {amount} for {name} on {date}.",
};

type Copy = typeof en;
const copy: Record<Language, Copy & { cash?: string }> = {
  en,
  hi: {
    dip: "{date} को आपका बैलेंस मिनिमम से नीचे जाकर {amount} हो सकता है।",
    funded: "आप {requested} में से {funded} दे सकते हैं।",
    missing: "अभी भी {amount} कम पड़ेंगे।",
    permission: "और बचत इस्तेमाल करने के लिए आपकी मंज़ूरी चाहिए।",
    goal: "आपने {name} के लिए {amount} बचाए हैं।",
    expected: "आप {date} तक ये लक्ष्य पूरा कर सकते हैं।",
    noDate: "अभी की बचत से लक्ष्य पूरा होने की तारीख नहीं मिल रही है।",
    gap: "{date} को भी {amount} कम पड़ेंगे।",
    noGoals: "आपने अभी बचत का कोई लक्ष्य नहीं रखा है।",
    unsafe: "इस प्लान से आपका बैलेंस मिनिमम से नीचे चला जाएगा।",
    save: "{name} पर खर्च घटाकर आप हर महीने करीब {amount} बचा सकते हैं।",
    noCuts: "अभी ऐसा कोई खर्च नहीं है जिसमें आप कटौती कर सकें।",
    purchase: "कुल खर्च {amount} होगा। पहली पेमेंट {date} को होगी।",
    noOptions: "आपकी शर्तों के हिसाब से कोई विकल्प नहीं मिला।",
    pause: "इसके लिए {months} महीने तक बचत रोकनी पड़ेगी।",
    cuts: "इसके लिए खर्च घटाना पड़ेगा।",
    goalMoney: "इसमें आपके लक्ष्य की बचत से {amount} लगेंगे।",
    draft: "खर्च का ड्राफ़्ट देख लें। {date} को {name} के लिए {amount}।",
  },
  te: {
    dip: "{date} రోజు మీ బ్యాలెన్స్ మినిమమ్ కంటే తక్కువై {amount}కి పడిపోవచ్చు.",
    funded: "మొత్తం {requested}లో మీరు {funded} వరకు చెల్లించొచ్చు.",
    missing: "ఇంకా {amount} కావాలి.",
    permission: "మరింత పొదుపు వాడాలంటే మీ అనుమతి కావాలి.",
    goal: "మీరు {name} కోసం ఇప్పటివరకు {amount} దాచారు.",
    expected: "{date} నాటికి మీ టార్గెట్ చేరుకోవచ్చు.",
    noDate: "ఇలాగే దాచుకుంటే టార్గెట్ ఎప్పుడు చేరుకుంటారో చెప్పలేం.",
    gap: "{date} నాటికి ఇంకా {amount} తక్కువ పడుతుంది.",
    noGoals: "మీరు ఇంకా పొదుపు టార్గెట్ పెట్టుకోలేదు.",
    unsafe: "ఈ ప్లాన్‌తో మీ బ్యాలెన్స్ మినిమమ్ కంటే తక్కువైపోతుంది.",
    save: "మీరు {name} మీద ఖర్చు తగ్గిస్తే నెలకు దాదాపు {amount} ఆదా చేయొచ్చు.",
    noCuts: "మీ ప్లాన్‌లో ప్రస్తుతం తగ్గించుకోగల ఖర్చులేవీ లేవు.",
    purchase: "మీకు మొత్తం {amount} ఖర్చవుతుంది. మొదటి పేమెంట్ {date} రోజు చేయాలి.",
    noOptions: "మీరు చెప్పిన షరతులకు సరిపోయే ఆప్షన్ ఏదీ లేదు.",
    pause: "ఇందుకోసం {months} నెలల పాటు పొదుపు ఆపాలి.",
    cuts: "ఇందుకోసం ఖర్చులు తగ్గించాలి.",
    goalMoney: "మీ టార్గెట్ కోసం దాచిన డబ్బులోంచి {amount} వాడాలి.",
    draft: "ఖర్చు డ్రాఫ్ట్ ఒకసారి చూసుకోండి. {date} రోజు {name} కోసం {amount}.",
  },
  ta: {
    cash: "இன்று நீங்கள் {amount} வரை செலவு செய்யலாம்.",
    dip: "{date} அன்று உங்கள் பேலன்ஸ் குறைந்தபட்சத்தை விடக் குறைந்து {amount} ஆகலாம்.",
    funded: "{requested} இல் நீங்கள் {funded} செலுத்தலாம்.",
    missing: "இன்னும் {amount} தேவை.",
    permission: "கூடுதல் சேமிப்பைப் பயன்படுத்த உங்கள் அனுமதி தேவை.",
    goal: "{name} காக நீங்கள் {amount} சேமித்துள்ளீர்கள்.",
    expected: "{date}க்குள் இலக்கை அடையலாம்.",
    noDate: "இப்போதைய சேமிப்பில் இலக்கை எப்போது அடைவீர்கள் என்று சொல்ல முடியாது.",
    gap: "{date} அன்று இன்னும் {amount} குறைவாக இருக்கும்.",
    noGoals: "நீங்கள் இன்னும் சேமிப்பு இலக்கு எதுவும் வைக்கவில்லை.",
    unsafe: "இந்தத் திட்டத்தில் பேலன்ஸ் குறைந்தபட்சத்தை விடக் குறையும்.",
    save: "{name} செலவைக் குறைத்தால் மாதம் சுமார் {amount} சேமிக்கலாம்.",
    noCuts: "இப்போது குறைக்கக்கூடிய செலவுகள் எதுவும் இல்லை.",
    purchase: "மொத்தச் செலவு {amount}. முதல் கட்டணம் {date} அன்று.",
    noOptions: "உங்கள் நிபந்தனைகளுக்கு ஏற்ற வழி இல்லை.",
    pause: "{months} மாதங்களுக்கு சேமிப்பை நிறுத்த வேண்டும்.",
    cuts: "இதற்கு செலவுகளைக் குறைக்க வேண்டும்.",
    goalMoney: "இலக்குக்காகச் சேமித்ததில் {amount} தேவைப்படும்.",
    draft: "செலவு விவரத்தைச் சரிபாருங்கள். {date} அன்று {name} காக {amount}.",
  },
  kn: {
    cash: "ಇಂದು ನೀವು {amount} ವರೆಗೆ ಖರ್ಚು ಮಾಡಬಹುದು.",
    dip: "{date} ರಂದು ನಿಮ್ಮ ಬ್ಯಾಲೆನ್ಸ್ ಕನಿಷ್ಠ ಮಿತಿಗಿಂತ ಕಡಿಮೆಯಾಗಿ {amount} ಆಗಬಹುದು.",
    funded: "ನೀವು {requested} ಪೈಕಿ {funded} ಪಾವತಿಸಬಹುದು.",
    missing: "ಇನ್ನೂ {amount} ಬೇಕು.",
    permission: "ಹೆಚ್ಚಿನ ಉಳಿತಾಯ ಬಳಸಲು ನಿಮ್ಮ ಅನುಮತಿ ಬೇಕು.",
    goal: "ನೀವು {name}ಗಾಗಿ {amount} ಉಳಿಸಿದ್ದೀರಿ.",
    expected: "{date}ರೊಳಗೆ ಗುರಿ ತಲುಪಬಹುದು.",
    noDate: "ಈಗಿನ ಉಳಿತಾಯದಲ್ಲಿ ಗುರಿ ತಲುಪುವ ದಿನಾಂಕ ಹೇಳಲಾಗದು.",
    gap: "{date} ರಂದು ಇನ್ನೂ {amount} ಕೊರತೆ ಇರುತ್ತದೆ.",
    noGoals: "ನೀವು ಇನ್ನೂ ಉಳಿತಾಯದ ಗುರಿ ಇಟ್ಟಿಲ್ಲ.",
    unsafe: "ಈ ಯೋಜನೆಯಿಂದ ಬ್ಯಾಲೆನ್ಸ್ ಕನಿಷ್ಠ ಮಿತಿಗಿಂತ ಕಡಿಮೆಯಾಗುತ್ತದೆ.",
    save: "{name} ವೆಚ್ಚ ಕಡಿಮೆ ಮಾಡಿದರೆ ತಿಂಗಳಿಗೆ ಸುಮಾರು {amount} ಉಳಿಸಬಹುದು.",
    noCuts: "ಸದ್ಯ ಕಡಿಮೆ ಮಾಡಬಹುದಾದ ಖರ್ಚುಗಳಿಲ್ಲ.",
    purchase: "ಒಟ್ಟು ವೆಚ್ಚ {amount}. ಮೊದಲ ಪಾವತಿ {date} ರಂದು.",
    noOptions: "ನಿಮ್ಮ ಷರತ್ತುಗಳಿಗೆ ಹೊಂದುವ ಆಯ್ಕೆ ಇಲ್ಲ.",
    pause: "{months} ತಿಂಗಳು ಉಳಿತಾಯ ನಿಲ್ಲಿಸಬೇಕು.",
    cuts: "ಇದಕ್ಕೆ ಖರ್ಚು ಕಡಿಮೆ ಮಾಡಬೇಕು.",
    goalMoney: "ಗುರಿಗಾಗಿ ಉಳಿಸಿದ ಹಣದಿಂದ {amount} ಬೇಕಾಗುತ್ತದೆ.",
    draft: "ಖರ್ಚಿನ ಕರಡು ಪರಿಶೀಲಿಸಿ. {date} ರಂದು {name}ಗಾಗಿ {amount}.",
  },
  ml: {
    cash: "ഇന്ന് നിങ്ങൾക്ക് {amount} വരെ ചെലവാക്കാം.",
    dip: "{date}ന് നിങ്ങളുടെ ബാലൻസ് കുറഞ്ഞ പരിധിക്കും താഴെ {amount} ആയി കുറയാം.",
    funded: "{requested}ൽ നിങ്ങൾക്ക് {funded} നൽകാം.",
    missing: "ഇനിയും {amount} വേണം.",
    permission: "സമ്പാദ്യത്തിൽ നിന്ന് കൂടുതൽ എടുക്കാൻ നിങ്ങളുടെ അനുമതി വേണം.",
    goal: "{name}നായി നിങ്ങൾ {amount} മാറ്റിവച്ചു.",
    expected: "{date}നകം ലക്ഷ്യം കൈവരിക്കാം.",
    noDate: "ഇപ്പോഴത്തെ സമ്പാദ്യം കൊണ്ട് എപ്പോൾ ലക്ഷ്യം കൈവരിക്കുമെന്ന് പറയാനാവില്ല.",
    gap: "{date}ന് ഇനിയും {amount} കുറവുണ്ടാകും.",
    noGoals: "നിങ്ങൾ ഇതുവരെ സമ്പാദ്യ ലക്ഷ്യം ചേർത്തിട്ടില്ല.",
    unsafe: "ഈ പ്ലാനിൽ ബാലൻസ് കുറഞ്ഞ പരിധിക്കും താഴെയാകും.",
    save: "{name} ചെലവ് കുറച്ചാൽ മാസം ഏകദേശം {amount} ലാഭിക്കാം.",
    noCuts: "ഇപ്പോൾ കുറയ്ക്കാവുന്ന ചെലവുകളില്ല.",
    purchase: "ആകെ ചെലവ് {amount}. ആദ്യത്തെ പേയ്‌മെന്റ് {date}ന്.",
    noOptions: "നിങ്ങളുടെ നിബന്ധനകൾക്ക് യോജിച്ച വഴിയില്ല.",
    pause: "{months} മാസത്തേക്ക് സമ്പാദ്യം നിർത്തിവയ്ക്കണം.",
    cuts: "ഇതിനായി ചെലവ് കുറയ്ക്കണം.",
    goalMoney: "ലക്ഷ്യത്തിനായി മാറ്റിവച്ചതിൽ നിന്ന് {amount} വേണം.",
    draft: "ചെലവിന്റെ കരട് നോക്കൂ. {date}ന് {name}നായി {amount}.",
  },
  mr: {
    cash: "आज तुम्ही {amount} पर्यंत खर्च करू शकता.",
    dip: "{date} रोजी तुमचा बॅलन्स किमान मर्यादेपेक्षा कमी होऊन {amount} होऊ शकतो.",
    funded: "तुम्ही {requested} पैकी {funded} देऊ शकता.",
    missing: "आणखी {amount} लागतील.",
    permission: "अधिक बचत वापरण्यासाठी तुमची परवानगी हवी आहे.",
    goal: "तुम्ही {name} साठी {amount} साठवले आहेत.",
    expected: "{date} पर्यंत ध्येय गाठता येईल.",
    noDate: "सध्याच्या बचतीवर ध्येय कधी गाठाल हे सांगता येत नाही.",
    gap: "{date} रोजी {amount} कमी पडतील.",
    noGoals: "तुम्ही अजून बचतीचे ध्येय ठरवलेले नाही.",
    unsafe: "या योजनेमुळे बॅलन्स किमान मर्यादेपेक्षा खाली जाईल.",
    save: "{name} वरचा खर्च कमी केल्यास महिन्याला सुमारे {amount} वाचतील.",
    noCuts: "सध्या कमी करता येतील असे खर्च नाहीत.",
    purchase: "एकूण खर्च {amount}. पहिले पेमेंट {date} रोजी.",
    noOptions: "तुमच्या अटींमध्ये कोणताही पर्याय बसत नाही.",
    pause: "बचत {months} महिने थांबवावी लागेल.",
    cuts: "खर्च कमी करावा लागेल.",
    goalMoney: "ध्येयासाठी साठवलेल्या पैशांतून {amount} लागतील.",
    draft: "खर्चाचा मसुदा तपासा. {date} रोजी {name} साठी {amount}.",
  },
  bn: {
    cash: "আজ আপনি {amount} পর্যন্ত খরচ করতে পারেন।",
    dip: "{date} তারিখে আপনার ব্যালেন্স ন্যূনতম সীমার নিচে নেমে {amount} হতে পারে।",
    funded: "আপনি {requested} এর মধ্যে {funded} দিতে পারবেন।",
    missing: "আরও {amount} লাগবে।",
    permission: "আরও সঞ্চয় ব্যবহার করতে আপনার অনুমতি লাগবে।",
    goal: "আপনি {name} এর জন্য {amount} জমিয়েছেন।",
    expected: "{date} এর মধ্যে লক্ষ্যে পৌঁছাতে পারেন।",
    noDate: "এভাবে সঞ্চয় করলে কবে লক্ষ্যে পৌঁছাবেন তা বলা যাচ্ছে না।",
    gap: "{date} তারিখে আরও {amount} কম পড়বে।",
    noGoals: "আপনি এখনও সঞ্চয়ের লক্ষ্য ঠিক করেননি।",
    unsafe: "এই পরিকল্পনায় ব্যালেন্স ন্যূনতম সীমার নিচে নামবে।",
    save: "{name} বাবদ খরচ কমালে মাসে প্রায় {amount} বাঁচাতে পারেন।",
    noCuts: "আপাতত কমানোর মতো খরচ নেই।",
    purchase: "মোট খরচ {amount}। প্রথম পেমেন্ট {date} তারিখে।",
    noOptions: "আপনার শর্তের সঙ্গে কোনো বিকল্প মেলেনি।",
    pause: "সঞ্চয় {months} মাস বন্ধ রাখতে হবে।",
    cuts: "এর জন্য খরচ কমাতে হবে।",
    goalMoney: "লক্ষ্যের জন্য জমানো টাকা থেকে {amount} লাগবে।",
    draft: "খরচের খসড়া দেখে নিন। {date} তারিখে {name} বাবদ {amount}।",
  },
  gu: {
    cash: "આજે તમે {amount} સુધી ખર્ચ કરી શકો છો.",
    dip: "{date}ના રોજ તમારું બેલેન્સ લઘુતમ મર્યાદાથી નીચે જઈને {amount} થઈ શકે છે.",
    funded: "તમે {requested}માંથી {funded} ચૂકવી શકો છો.",
    missing: "હજુ {amount} જોઈશે.",
    permission: "વધુ બચત વાપરવા માટે તમારી મંજૂરી જોઈએ.",
    goal: "તમે {name} માટે {amount} બચાવ્યા છે.",
    expected: "{date} સુધીમાં લક્ષ્ય સુધી પહોંચી શકો છો.",
    noDate: "હાલની બચતથી લક્ષ્ય ક્યારે પૂરું થશે તે કહી શકાય નહીં.",
    gap: "{date}ના રોજ {amount} ઓછા પડશે.",
    noGoals: "તમે હજુ બચતનું લક્ષ્ય નક્કી કર્યું નથી.",
    unsafe: "આ યોજનાથી બેલેન્સ લઘુતમ મર્યાદાથી નીચે જશે.",
    save: "{name}નો ખર્ચ ઘટાડીને તમે મહિને આશરે {amount} બચાવી શકો છો.",
    noCuts: "હાલમાં ઘટાડી શકાય એવો ખર્ચ નથી.",
    purchase: "કુલ ખર્ચ {amount}. પહેલી ચુકવણી {date}ના રોજ.",
    noOptions: "તમારી શરતો પ્રમાણે કોઈ વિકલ્પ મળ્યો નથી.",
    pause: "{months} મહિના માટે બચત રોકવી પડશે.",
    cuts: "આ માટે ખર્ચ ઘટાડવો પડશે.",
    goalMoney: "લક્ષ્ય માટેની બચતમાંથી {amount} જોઈશે.",
    draft: "ખર્ચનો ડ્રાફ્ટ તપાસો. {date}ના રોજ {name} માટે {amount}.",
  },
  pa: {
    cash: "ਅੱਜ ਤੁਸੀਂ {amount} ਤੱਕ ਖਰਚ ਕਰ ਸਕਦੇ ਹੋ।",
    dip: "{date} ਨੂੰ ਤੁਹਾਡਾ ਬੈਲੇਂਸ ਘੱਟੋ-ਘੱਟ ਹੱਦ ਤੋਂ ਹੇਠਾਂ ਜਾ ਕੇ {amount} ਹੋ ਸਕਦਾ ਹੈ।",
    funded: "ਤੁਸੀਂ {requested} ਵਿੱਚੋਂ {funded} ਦੇ ਸਕਦੇ ਹੋ।",
    missing: "ਅਜੇ {amount} ਹੋਰ ਚਾਹੀਦੇ ਹਨ।",
    permission: "ਹੋਰ ਬੱਚਤ ਵਰਤਣ ਲਈ ਤੁਹਾਡੀ ਮਨਜ਼ੂਰੀ ਚਾਹੀਦੀ ਹੈ।",
    goal: "ਤੁਸੀਂ {name} ਲਈ {amount} ਬਚਾਏ ਹਨ।",
    expected: "{date} ਤੱਕ ਟੀਚਾ ਪੂਰਾ ਹੋ ਸਕਦਾ ਹੈ।",
    noDate: "ਮੌਜੂਦਾ ਬੱਚਤ ਨਾਲ ਟੀਚਾ ਕਦੋਂ ਪੂਰਾ ਹੋਵੇਗਾ, ਦੱਸਣਾ ਮੁਸ਼ਕਲ ਹੈ।",
    gap: "{date} ਨੂੰ {amount} ਘੱਟ ਪੈਣਗੇ।",
    noGoals: "ਤੁਸੀਂ ਅਜੇ ਬੱਚਤ ਦਾ ਟੀਚਾ ਨਹੀਂ ਰੱਖਿਆ।",
    unsafe: "ਇਸ ਪਲਾਨ ਨਾਲ ਬੈਲੇਂਸ ਘੱਟੋ-ਘੱਟ ਹੱਦ ਤੋਂ ਹੇਠਾਂ ਚਲਾ ਜਾਵੇਗਾ।",
    save: "{name} ਦਾ ਖਰਚ ਘਟਾ ਕੇ ਤੁਸੀਂ ਮਹੀਨੇ ਦੇ ਲਗਭਗ {amount} ਬਚਾ ਸਕਦੇ ਹੋ।",
    noCuts: "ਫਿਲਹਾਲ ਘਟਾਉਣ ਵਾਲਾ ਕੋਈ ਖਰਚ ਨਹੀਂ ਹੈ।",
    purchase: "ਕੁੱਲ ਖਰਚ {amount} ਹੋਵੇਗਾ। ਪਹਿਲੀ ਪੇਮੈਂਟ {date} ਨੂੰ ਹੋਵੇਗੀ।",
    noOptions: "ਤੁਹਾਡੀਆਂ ਸ਼ਰਤਾਂ ਮੁਤਾਬਕ ਕੋਈ ਵਿਕਲਪ ਨਹੀਂ ਮਿਲਿਆ।",
    pause: "{months} ਮਹੀਨੇ ਬੱਚਤ ਰੋਕਣੀ ਪਵੇਗੀ।",
    cuts: "ਇਸ ਲਈ ਖਰਚ ਘਟਾਉਣਾ ਪਵੇਗਾ।",
    goalMoney: "ਟੀਚੇ ਲਈ ਬਚਾਏ ਪੈਸਿਆਂ ਵਿੱਚੋਂ {amount} ਲੱਗਣਗੇ।",
    draft: "ਖਰਚ ਦਾ ਡਰਾਫਟ ਵੇਖ ਲਓ। {date} ਨੂੰ {name} ਲਈ {amount}।",
  },
  or: {
    cash: "ଆଜି ଆପଣ {amount} ପର୍ଯ୍ୟନ୍ତ ଖର୍ଚ୍ଚ କରିପାରିବେ।",
    dip: "{date}ରେ ଆପଣଙ୍କ ବାଲାନ୍ସ ସର୍ବନିମ୍ନ ସୀମା ତଳକୁ ଖସି {amount} ହୋଇପାରେ।",
    funded: "ଆପଣ {requested} ମଧ୍ୟରୁ {funded} ଦେଇପାରିବେ।",
    missing: "ଆଉ {amount} ଦରକାର।",
    permission: "ଅଧିକ ସଞ୍ଚୟ ବ୍ୟବହାର କରିବାକୁ ଆପଣଙ୍କ ଅନୁମତି ଦରକାର।",
    goal: "ଆପଣ {name} ପାଇଁ {amount} ସଞ୍ଚୟ କରିଛନ୍ତି।",
    expected: "{date} ସୁଦ୍ଧା ଲକ୍ଷ୍ୟ ପୂରଣ ହୋଇପାରେ।",
    noDate: "ଏବେର ସଞ୍ଚୟରେ ଲକ୍ଷ୍ୟ କେବେ ପୂରଣ ହେବ କହିହେବ ନାହିଁ।",
    gap: "{date}ରେ {amount} କମ୍ ପଡ଼ିବ।",
    noGoals: "ଆପଣ ଏଯାଏ ସଞ୍ଚୟ ଲକ୍ଷ୍ୟ ରଖିନାହାନ୍ତି।",
    unsafe: "ଏହି ଯୋଜନାରେ ବାଲାନ୍ସ ସର୍ବନିମ୍ନ ସୀମା ତଳକୁ ଖସିବ।",
    save: "{name} ଖର୍ଚ୍ଚ କମାଇଲେ ମାସକୁ ପ୍ରାୟ {amount} ସଞ୍ଚୟ କରିପାରିବେ।",
    noCuts: "ଏବେ କମାଇ ହେବା ଭଳି ଖର୍ଚ୍ଚ ନାହିଁ।",
    purchase: "ମୋଟ ଖର୍ଚ୍ଚ {amount}। ପ୍ରଥମ ପେମେଣ୍ଟ {date}ରେ।",
    noOptions: "ଆପଣଙ୍କ ସର୍ତ୍ତ ଅନୁସାରେ କୌଣସି ବିକଳ୍ପ ମିଳିଲା ନାହିଁ।",
    pause: "{months} ମାସ ସଞ୍ଚୟ ବନ୍ଦ ରଖିବାକୁ ହେବ।",
    cuts: "ଏଥିପାଇଁ ଖର୍ଚ୍ଚ କମାଇବାକୁ ହେବ।",
    goalMoney: "ଲକ୍ଷ୍ୟ ପାଇଁ ସଞ୍ଚୟ କରିଥିବା ଟଙ୍କାରୁ {amount} ଲାଗିବ।",
    draft: "ଖର୍ଚ୍ଚର ଡ୍ରାଫ୍ଟ ଦେଖନ୍ତୁ। {date}ରେ {name} ପାଇଁ {amount}।",
  },
};

function fill(pattern: string, values: Record<string, string | number>): string {
  return pattern.replace(/\{(\w+)\}/g, (_, key: string) => {
    if (!Object.hasOwn(values, key)) throw new Error(`Missing answer field ${key}`);
    return String(values[key]);
  });
}

/** The payments given, in that order, saying which come in and which are held. */
export function upcomingAnswer(payments: Pick<Dated, "name" | "direction" | "amount" | "date" | "held">[], language: Language): string {
  const words = upcomingCopy[language];
  return payments.map(({ name, direction, amount, date, held }) =>
    fill(direction === "out" ? words.out : held ? words.held : words.in, {
      name, amount: formatMoney(amount, language), date: formatDate(date, language, { year: true }),
    })).join(" ");
}

/** Render the same validated numbers used on the card. Keep supplied names as data. */
export function financeAnswer(tool: string, facts: unknown, language: Language): string {
  const text = copy[language];
  const money = (amount: number) => formatMoney(amount, language);
  const date = (value: string) => formatDate(value, language, { year: true });
  const dip = (point: { date: string; amount: number }) =>
    fill(text.dip, { date: date(point.date), amount: money(point.amount) });
  const parts: string[] = [];

  switch (tool) {
    case "get_cash_flow": {
      const cash = facts as FinanceFacts<"get_cash_flow">;
      const values = { amount: money(cash.safeSpendingToday) };
      parts.push(text.cash ? fill(text.cash, values) : translate(language, "answer.spareToday", values));
      const warning = cash.laterWarning ?? cash.existingShortfall.firstBelow;
      if (warning) parts.push(dip(warning));
      break;
    }
    case "plan_break": {
      const plan = facts as FinanceFacts<"plan_break">;
      parts.push(fill(text.funded, { funded: money(plan.funded), requested: money(plan.requested) }));
      if (plan.uncovered > 0) parts.push(fill(text.missing, { amount: money(plan.uncovered) }));
      if (plan.sourceRequiringPermission) parts.push(text.permission);
      if (!plan.balanceFloorSafe) parts.push(text.unsafe);
      else if (plan.laterWarning) parts.push(dip(plan.laterWarning));
      break;
    }
    case "get_goals": {
      const plan = facts as FinanceFacts<"get_goals">;
      if (!plan.goals.length) return text.noGoals;
      for (const goal of plan.goals) {
        parts.push(fill(text.goal, { name: goal.name, amount: money(goal.saved) }));
        parts.push(goal.reachedOn ? fill(text.expected, { date: date(goal.reachedOn) }) : text.noDate);
        if (goal.shortBy > 0) parts.push(fill(text.gap, { amount: money(goal.shortBy), date: date(goal.wantedBy) }));
      }
      if (!plan.savingPlanAffordable) parts.push(text.unsafe);
      break;
    }
    case "find_savings": {
      const { ideas } = facts as FinanceFacts<"find_savings">;
      const best = ideas[0]?.cut;
      return best ? fill(text.save, { name: best.name, amount: money(best.savedPerMonth) }) : text.noCuts;
    }
    case "check_purchase": {
      const { options } = facts as FinanceFacts<"check_purchase">;
      const best = options[0];
      if (!best) return text.noOptions;
      if (!best.safe) return dip(best.lowest);
      const total = fill(text.purchase, { amount: money(best.totalCost), date: date(best.firstPaymentDate) });
      parts.push(best.kind === "emi" ? `EMI — ${total}` : total);
      if (best.pausedMonths) {
        const pause = language === "en" && best.pausedMonths === 1 ? "This would pause savings for one month." : text.pause;
        parts.push(fill(pause, { months: best.pausedMonths }));
      }
      if (best.cuts.length) parts.push(text.cuts);
      if (best.goalMoneyUsed > 0) parts.push(fill(text.goalMoney, { amount: money(best.goalMoneyUsed) }));
      const earlier = best.existingShortfall.firstBelow;
      if (earlier && earlier.date < best.firstPaymentDate) parts.push(dip(earlier));
      if (best.laterWarning) parts.push(dip(best.laterWarning));
      break;
    }
    case "draft_expense": {
      const draft = facts as FinanceFacts<"draft_expense">;
      return fill(text.draft, { amount: money(draft.amount), name: draft.category, date: date(draft.date) });
    }
    case "check_dispatch": {
      const check = facts as FinanceFacts<"check_dispatch">;
      const words = dispatchCopy[language];
      const now = check.after ?? check.before;
      const checked = [check.shortEarlier, now].filter((day) => day !== null);
      if (check.after) parts.push(words.changed);
      for (const day of checked) {
        parts.push(fill(words.left, { date: date(day.date), amount: money(day.left) }));
        parts.push(day.short > 0 ? fill(words.below, { amount: money(day.short) }) : words.above);
      }
      for (const day of check.changedDays.filter((one) => one.date >= now.date)) {
        parts.push(fill(words.endDay, { date: date(day.date), amount: money(day.endBalance) }));
      }
      if (checked.some((day) => day.short > 0)) {
        const lower = check.mostToPayIfOnlyOneIsLowered.filter((item) => item.amount > 0 && item.amount < item.planned);
        if (lower.length) check.payInFull.forEach((name) => parts.push(fill(words.inFull, { name })));
        // Each amount only works while the other payment is made in full, so the second is said as "or".
        lower.slice(0, 2).forEach((item, i) => parts.push(fill(i ? words.orAtMost : words.atMost, { name: item.name, amount: money(item.amount) })));
        if (lower.length) parts.push(words.restLater);
      }
      break;
    }
    case "check_slow_week": {
      const week = facts as FinanceFacts<"check_slow_week">;
      const words = slowWeekCopy[language];
      const { slowFirstShort: first, slowTightest: tightest } = week;
      parts.push(fill(words.payout, { date: date(week.payoutDate), slow: money(week.slowPayout), usual: money(week.usualPayout) }));
      if (!first) {
        parts.push(fill(words.safe, { date: date(week.checkedThrough) }));
        break;
      }
      parts.push(fill(words.drops, { date: date(first.date), amount: money(first.left) }));
      if (tightest.date !== first.date) parts.push(fill(words.tightest, { date: date(tightest.date), amount: money(tightest.left) }));
      parts.push(fill(words.needed, { amount: money(week.extraNeeded) }));
      break;
    }
    default:
      throw new Error(`No finance answer for ${tool}`);
  }
  return parts.join(" ");
}
