import type { Language } from "./languages";

/** Written out because phones don't all carry month names for every Indian language. */
const MONTHS: Record<Language, readonly string[]> = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  hi: ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"],
  te: ["జనవరి", "ఫిబ్రవరి", "మార్చి", "ఏప్రిల్", "మే", "జూన్", "జులై", "ఆగస్టు", "సెప్టెంబర్", "అక్టోబర్", "నవంబర్", "డిసెంబర్"],
  ta: ["ஜனவரி", "பிப்ரவரி", "மார்ச்", "ஏப்ரல்", "மே", "ஜூன்", "ஜூலை", "ஆகஸ்ட்", "செப்டம்பர்", "அக்டோபர்", "நவம்பர்", "டிசம்பர்"],
  kn: ["ಜನವರಿ", "ಫೆಬ್ರವರಿ", "ಮಾರ್ಚ್", "ಏಪ್ರಿಲ್", "ಮೇ", "ಜೂನ್", "ಜುಲೈ", "ಆಗಸ್ಟ್", "ಸೆಪ್ಟೆಂಬರ್", "ಅಕ್ಟೋಬರ್", "ನವೆಂಬರ್", "ಡಿಸೆಂಬರ್"],
  ml: ["ജനുവരി", "ഫെബ്രുവരി", "മാർച്ച്", "ഏപ്രിൽ", "മേയ്", "ജൂൺ", "ജൂലൈ", "ഓഗസ്റ്റ്", "സെപ്റ്റംബർ", "ഒക്‌ടോബർ", "നവംബർ", "ഡിസംബർ"],
  mr: ["जानेवारी", "फेब्रुवारी", "मार्च", "एप्रिल", "मे", "जून", "जुलै", "ऑगस्ट", "सप्टेंबर", "ऑक्टोबर", "नोव्हेंबर", "डिसेंबर"],
  bn: ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"],
  gu: ["જાન્યુઆરી", "ફેબ્રુઆરી", "માર્ચ", "એપ્રિલ", "મે", "જૂન", "જુલાઈ", "ઑગસ્ટ", "સપ્ટેમ્બર", "ઑક્ટોબર", "નવેમ્બર", "ડિસેમ્બર"],
  pa: ["ਜਨਵਰੀ", "ਫ਼ਰਵਰੀ", "ਮਾਰਚ", "ਅਪ੍ਰੈਲ", "ਮਈ", "ਜੂਨ", "ਜੁਲਾਈ", "ਅਗਸਤ", "ਸਤੰਬਰ", "ਅਕਤੂਬਰ", "ਨਵੰਬਰ", "ਦਸੰਬਰ"],
  or: ["ଜାନୁଆରୀ", "ଫେବୃଆରୀ", "ମାର୍ଚ୍ଚ", "ଅପ୍ରେଲ", "ମଇ", "ଜୁନ", "ଜୁଲାଇ", "ଅଗଷ୍ଟ", "ସେପ୍ଟେମ୍ବର", "ଅକ୍ଟୋବର", "ନଭେମ୍ବର", "ଡିସେମ୍ବର"],
};

/** 1 is January. */
export const monthName = (month: number, language: Language) => MONTHS[language][month - 1];

/** Sunday first. Browsers carry no Odia, and only some of Punjabi, so theirs come out in English. */
const WEEKDAYS: Partial<Record<Language, readonly string[]>> = {
  pa: ["ਐਤਵਾਰ", "ਸੋਮਵਾਰ", "ਮੰਗਲਵਾਰ", "ਬੁੱਧਵਾਰ", "ਵੀਰਵਾਰ", "ਸ਼ੁੱਕਰਵਾਰ", "ਸ਼ਨਿੱਚਰਵਾਰ"],
  or: ["ରବିବାର", "ସୋମବାର", "ମଙ୍ଗଳବାର", "ବୁଧବାର", "ଗୁରୁବାର", "ଶୁକ୍ରବାର", "ଶନିବାର"],
};
/** For the top of a calendar and along a chart, where the whole name doesn't fit. */
const SHORT_WEEKDAYS: typeof WEEKDAYS = {
  pa: ["ਐਤ", "ਸੋਮ", "ਮੰਗਲ", "ਬੁੱਧ", "ਵੀਰ", "ਸ਼ੁੱਕਰ", "ਸ਼ਨਿੱਚਰ"],
  or: ["ରବି", "ସୋମ", "ମଙ୍ଗଳ", "ବୁଧ", "ଗୁରୁ", "ଶୁକ୍ର", "ଶନି"],
};
const SHORT_MONTHS: Partial<Record<Language, readonly string[]>> = {
  or: ["ଜାନୁ", "ଫେବୃ", "ମାର୍ଚ୍ଚ", "ଅପ୍ରେଲ", "ମଇ", "ଜୁନ", "ଜୁଲାଇ", "ଅଗଷ୍ଟ", "ସେପ୍ଟେ", "ଅକ୍ଟୋ", "ନଭେ", "ଡିସେ"],
};
const EN_DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const EN_MONTHS = MONTHS.en.map((name) => name.slice(0, 3).toLowerCase());

/** Puts our own names where a browser that lacks the language wrote English ones, such as "Friday 8 January". */
export function withOwnDateNames(text: string, language: Language, short: { weekday: boolean; month: boolean }): string {
  if (language === "en") return text;
  return text.replace(/[A-Za-z]{3,}/g, (word) => {
    const start = word.slice(0, 3).toLowerCase();
    const [day, month] = [EN_DAYS.indexOf(start), EN_MONTHS.indexOf(start)];
    if (day >= 0) return ((short.weekday && SHORT_WEEKDAYS[language]) || WEEKDAYS[language])?.[day] ?? word;
    if (month >= 0) return ((short.month && SHORT_MONTHS[language]) || MONTHS[language])[month];
    return word;
  });
}

/** Indian grouping and 0-9 digits in every language. The built-in formats for some languages use neither. */
const rupees = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** 140000 becomes "₹1,40,000", to the nearest rupee. */
export function formatMoney(amount: number, language: Language): string {
  void language; // The same everywhere today, but callers shouldn't rely on that.
  if (!Number.isFinite(amount)) throw new Error(`Not an amount: ${amount}`);
  const whole = Math.round(amount);
  return `${whole < 0 ? "-" : ""}₹${rupees.format(Math.abs(whole))}`;
}

/** "2026-12-25" becomes "25 December", or "డిసెంబర్ 25" in Telugu, where the month is said first. Pass `year` for dates that may fall in another year. */
export function formatDate(date: string, language: Language, options: { year?: boolean } = {}): string {
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00Z`) : null;
  if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date)
    throw new Error(`No such calendar date: ${date}`);
  const day = parsed.getUTCDate();
  const month = MONTHS[language][parsed.getUTCMonth()];
  const year = parsed.getUTCFullYear();
  if (language === "te") return options.year ? `${month} ${day}, ${year}` : `${month} ${day}`;
  return options.year ? `${day} ${month} ${year}` : `${day} ${month}`;
}
