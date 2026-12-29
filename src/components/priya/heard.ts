import * as more from "./more-words";

/**
 * What a spoken answer means: an amount, "none", a day of the month, or a goal.
 * Saaras usually writes digits, but not always, so amounts in words are read too. Anything unclear is null, so
 * Priya asks again. She never guesses.
 */

const THOUSAND = 1_000;
const LAKH = 1_00_000;
const CRORE = 1_00_00_000;
/** More than this is a mistake in hearing, not someone's salary. */
const MOST = 100 * CRORE;

const list = (from: number, words: string) => words.split(" ").map((word, i): [string, number] => [word, from + i]);
const also = (value: number, words: string) => words.split(" ").map((word): [string, number] => [word, value]);

/** Whole numbers in words. Hindi has its own word for each one up to 99. */
const NUMBERS = new Map<string, number>([
  ...list(0, "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen"),
  ...["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"].map((word, i): [string, number] => [word, 20 + i * 10]),
  ...list(1, "एक दो तीन चार पांच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चौवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे"),
  ...also(5, "पाँच"), ...also(6, "छः छ छै"), ...also(15, "पन्द्रह"), ...also(18, "अट्ठारह"), ...also(28, "अठाईस"), ...also(44, "चवालीस"),
  ...also(58, "अठावन"), ...also(88, "अठासी"), ...also(98, "अठानवे"),
  ...list(1, "ఒకటి రెండు మూడు నాలుగు ఐదు ఆరు ఏడు ఎనిమిది తొమ్మిది పది పదకొండు పన్నెండు పదమూడు పద్నాలుగు పదిహేను పదహారు పదిహేడు పద్దెనిమిది పంతొమ్మిది"),
  ...also(5, "అయిదు"), ...also(14, "పధ్నాలుగు"), ...also(19, "పందొమ్మిది"),
  ...["ఇరవై", "ముప్పై", "నలభై", "యాభై", "అరవై", "డెబ్బై", "ఎనభై", "తొంభై"].map((word, i): [string, number] => [word, 20 + i * 10]),
  ...also(20, "ఇరవయ్యి"), ...also(30, "ముప్ఫై"), ...also(40, "నలబై"), ...also(50, "యాబై"), ...also(70, "డెభై"), ...also(80, "ఎనబై"), ...also(90, "తొంబై"),
  ...also(0, "సున్నా शून्य ज़ीरो जीरो జీరో"),
].map(([word, value]) => [plain(word), value]));

const UNITS: [RegExp, number][] = [
  [/^(hundreds?|सौ|వంద(ల.*|లు)?|నూరు|నూట)$/, 100],
  [/^(k|thousands?|हजार|వెయ్యి|వేయి|వేలు|వేల.*)$/, THOUSAND],
  [/^(lakhs?|lacs?|लाख|లక్ష(ల.*|లు|ా)?)$/, LAKH],
  [/^(crores?|करोड|కోటి|కోట్ల.*|కోట్లు)$/, CRORE],
];
/** The start of a unit in a form that isn't known. Skipping it would lose the biggest part of the amount. */
const LIKE_UNIT = /^(thous|lak[hs]|lacs?|cror|हजा|लाख|करो|వెయ్|వేయి|వేల|లక్ష|కోటి|కోట్ల|వంద|నూరు|నూట)/;
/** The same units in the languages of ./more-words. */
const MORE_UNITS: [RegExp, number][] = [[more.HUNDRED, 100], [more.THOUSAND, THOUSAND], [more.LAKH, LAKH], [more.CRORE, CRORE]];
const unitOf = (word: string) => [...UNITS, ...MORE_UNITS].find(([pattern]) => pattern.test(word))?.[1];

/** Words that change the number after them: साढ़े पाँच is 5.5. */
const SHIFTS: Record<string, number> = { साढे: 0.5, सवा: 0.25, पौने: -0.25 };
const FIXED: Record<string, number> = { डेढ: 1.5, ढाई: 2.5 };
/** "One" before another number only means "about", as in ఒక మూడు వందలు. */
const ONE = new Set(["a", "an", "one", "एक", "ఒక"]);

/** One spelling for each word: no nukta, no joiners, Western digits, no commas inside a number. */
export function plain(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\u093c\u200b-\u200d\u2060]/g, "")
    // Every Indian script here has its ten digits at the same place in its block.
    .replace(/[०-९০-৯੦-੯૦-૯୦-୯௦-௯౦-౯೦-೯൦-൯]/g, (digit) => String((digit.charCodeAt(0) % 0x80) - 0x66))
    .replace(/(\d),(?=\d)/g, "$1");
}

function split(text: string): string[] {
  return plain(text)
    .replace(/₹|\brs\b\.?/g, " ")
    // "45k" and "1.5లక్షలు" are a number and a unit.
    .replace(/(\d)(?=[^\d.\s])/g, "$1 ")
    .replace(/[-–—/]/g, " ")
    .split(/\s+/)
    .map((word) => word.replace(/^[^\p{L}\p{M}\d]+|[^\p{L}\p{M}\d]+$/gu, ""))
    .filter(Boolean);
}

/** Each amount in the words, in order, and the words that belong to none. */
export function amountsIn(text: string): { amounts: number[]; rest: string[] } | null {
  const words = split(text);
  const amounts: number[] = [];
  const rest: string[] = [];
  let total = 0;
  let part: number | null = null;
  let shift: number | null = null;
  let lastUnit = Infinity;
  let tens = false;
  let open = false;
  const close = () => {
    if (open) amounts.push(total + (part ?? 0));
    total = 0;
    part = null;
    lastUnit = Infinity;
    tens = open = false;
  };
  for (const [i, word] of words.entries()) {
    const unit = unitOf(word);
    // లక్షన్నర is a lakh and a half, రెండున్నర is two and a half, అర లక్ష is half a lakh.
    const half = /^(.+)న్నర$/.exec(word)?.[1];
    if (half === "లక్ష") {
      close();
      [total, open, lastUnit] = [1.5 * LAKH, true, LAKH];
      continue;
    }
    // In these languages the number before it may be a word that isn't known. Reading "fifty thousand" as 1,000 would be a guess.
    if (unit && part === null && shift === null && i > 0 && (more.OTHER_SCRIPT.test(word) || more.MARATHI_NUMBER.test(words[i - 1]))) return null;
    if (unit) {
      // सवा लाख: a quarter more than one.
      if (shift !== null) {
        if (part !== null) return null;
        [part, shift] = [1 + shift, null];
      }
      if (unit === 100) {
        if (part !== null && part >= 100) return null;
        part = (part ?? 1) * 100;
        tens = false;
      } else {
        // "Five thousand two lakh" isn't a number.
        if (unit >= lastUnit) return null;
        total += (part ?? 1) * unit;
        part = null;
        lastUnit = unit;
        tens = false;
      }
      open = true;
      continue;
    }
    if (word in SHIFTS) {
      if (shift !== null) return null;
      shift = SHIFTS[word];
      continue;
    }
    if (ONE.has(word)) {
      const next = words[i + 1];
      if (next === undefined ? !open && words.length === 1 : unitOf(next)) {
        if (part !== null) return null;
        [part, open] = [1, true];
      } else rest.push(word);
      continue;
    }
    if (word === "అర" && unitOf(words[i + 1] ?? "")) {
      if (part !== null) return null;
      [part, open] = [0.5, true];
      continue;
    }
    const digits = /^\d+(\.\d+)?$/.test(word) ? Number(word) : undefined;
    const spoken = half === undefined ? NUMBERS.get(word) : halfOf(half);
    const value = digits ?? FIXED[word] ?? spoken;
    if (value === undefined) {
      if (LIKE_UNIT.test(word) || more.JOINED.test(word) || more.MARATHI_NUMBER.test(word)) return null;
      // "And" joins a number. Anything else ends it.
      if (word !== "and") {
        close();
        rest.push(word);
      }
      continue;
    }
    const whole = value + (shift ?? 0);
    shift = null;
    if (part === null) part = whole;
    // "Two hundred fifty", "ఇరవై ఐదు" and "twenty five" add up. "20 30" doesn't.
    else if (part % 100 === 0 && part >= 100 && whole < 100) part += whole;
    else if (tens && whole < 10 && digits === undefined) part += whole;
    else return null;
    tens = digits === undefined && whole >= 20 && whole % 10 === 0;
    open = true;
  }
  if (shift !== null) return null;
  close();
  return { amounts, rest };
}

/** "ఒకటి" and "ఒకటి + న్నర": one and a half. The joined word loses its last vowel. */
function halfOf(stem: string): number | undefined {
  for (const [word, value] of NUMBERS) if (word.startsWith(stem) && word.length - stem.length <= 1) return value + 0.5;
  return undefined;
}

const OWN_NONE = /^(no|none|nothing|nope|nil|don't|dont|not|नहीं|नही|ना|లేవు|లేదు|లేవండి|లేదండి|లేను|వద్దు|కాదు|ఏమీ|ఏమి)$/;

const NONE = { test: (word: string) => OWN_NONE.test(word) || more.NONE.test(word) };

const MINUS_WORD = /\bminus\b|\bnegative\b|మైనస్|माइनस|मायनस|மைனஸ்|ಮೈನಸ್|മൈനസ്|মাইনাস|માઇનસ|માઈનસ|ਮਾਈਨਸ|ମାଇନସ/i;
/** A sign that belongs to the number after it. The dash in "rent - 10,000" or "10-15" doesn't. */
const MINUS_SIGN = /^\s*[-−–]\s*₹?\s*(?=\d)|(?<=^|[\s(:=])[-−–]₹?(?=\d)|(?<=₹)\s*[-−–]\s*(?=\d)/;
/** Whether an amount was said as less than zero. Dropping the sign would turn a debt into money. */
export const saysMinus = (text: string) => MINUS_WORD.test(text) || MINUS_SIGN.test(plain(text));
/** The same words without the minus, to ask whether that is what they meant. */
export const withoutMinus = (text: string) => plain(text).replace(MINUS_WORD, " ").replace(MINUS_SIGN, " ");

export type Heard = number | "none" | null;

/** One amount, "none", or null when it isn't clear which. */
export function readAmount(text: string): Heard {
  if (saysMinus(text)) return null;
  const found = amountsIn(text);
  if (!found) return null;
  const { amounts, rest } = found;
  const none = rest.some((word) => NONE.test(word));
  if (amounts.length === 0) return none ? "none" : null;
  // Two amounts, or "no" with an amount, could mean either.
  if (amounts.length > 1 || none) return null;
  const amount = Math.round(amounts[0]);
  if (amount === 0) return "none";
  return amount <= MOST ? amount : null;
}

export const EVERY_DAY = new RegExp(`\\b(daily|(a|per|each|every) ?day)\\b|రోజు|रोज|दिन|${more.EVERY_DAY.source}`);
export const EVERY_WEEK = new RegExp(`\\b(weekly|(a|per|each|every) ?week)\\b|వార|हफ्त|सप्ताह|${more.EVERY_WEEK.source}`);

/** Everyday spending as an amount a month, also when they say "50 a day" or "వారానికి 500". */
export function readSpending(text: string): Heard {
  const amount = readAmount(text);
  if (typeof amount !== "number") return amount;
  const said = plain(text);
  if (EVERY_DAY.test(said)) return Math.round((amount * 365) / 12);
  if (EVERY_WEEK.test(said)) return Math.round((amount * 52) / 12);
  return amount;
}

/** A sentence in parts that each hold about one amount. `amountsIn` reads short answers, and gives up on "3,000, 2,500". */
export function parts(said: string): string[] {
  return said
    .split(/[,.;:!?।\n]+(?=\s|$)/)
    .filter((part) => part.trim())
    .flatMap((part) => (amountsIn(part) ? [part] : part.split(/\s+and\s+|(?<=\d)\s+(?=\d)/i)));
}

const SCALE = "\\d|hundred|thousand|lakh|వంద|వందలు|వేలు|వేల|లక్ష|सौ|हजार|लाख";
/** Signs that the amounts aren't separate things to add: a choice, a range, a correction, a price for each, or a length of time. */
const NOT_A_LIST = [
  // A choice or a correction can't be told from a list in these scripts yet.
  more.OTHER_SCRIPT,
  /\bor\b|లేదా|(^|\s)(या|किंवा|अथवा)(\s|$)/,
  new RegExp(`(${SCALE})\\s*(to|నుంచి|నుండి|से|ते)\\s+(\\d|\\p{L}+ (${SCALE}))`, "u"),
  /\b(wait|sorry|actually|i mean|rather)\b|కాదు|సారీ|सॉरी|मतलब/,
  /\beach\b(?! (month|week|day))|\bapiece\b|ఒక్కో|చెరో|हर एक|प्रत्येक/,
  /\d+ ?(days?|weeks?|months?|years?|రోజుల|వారాల|నెలల|दिन|हफ्त|महीने)/,
];
/** Smaller than this beside another amount is a count, as in "2 recharges of 350". */
const LEAST = 10;

/**
 * An answer that can hold several amounts, added up: "350 for recharge and 500 for shopping". One amount is read as before.
 * Null when they might not belong together, so Priya asks again.
 */
export function readTotal(text: string, { everyday = false } = {}): Heard {
  const one = everyday ? readSpending(text) : readAmount(text);
  if (one !== null || saysMinus(text)) return one;
  const said = plain(text);
  if (NOT_A_LIST.some((sign) => sign.test(said))) return null;
  const amounts: number[] = [];
  for (const part of parts(text).flatMap((each) => each.split(/\s+(?:and|plus|और|మరియు|ఇంకా)\s+/i))) {
    const found = amountsIn(part);
    if (!found) return null;
    const none = found.rest.some((word) => NONE.test(word));
    // "Nothing else" is fine beside an amount. A "no" of its own takes something back.
    if (none && (found.amounts.length > 0 || !saysNone(part))) return null;
    const words = plain(part);
    const [daily, weekly] = [everyday && EVERY_DAY.test(words), everyday && EVERY_WEEK.test(words)];
    // Which of them is a day's?
    if ((daily || weekly) && found.amounts.length > 1) return null;
    amounts.push(...found.amounts.map((amount) => Math.round(daily ? (amount * 365) / 12 : weekly ? (amount * 52) / 12 : amount)));
  }
  if (amounts.length === 0 || (amounts.length > 1 && amounts.some((amount) => amount < LEAST))) return null;
  const total = addUp(amounts);
  return total <= MOST ? total : null;
}

/** The sum, or the total when it was said too: "350 and 500, so 850". */
export function addUp(amounts: number[]): number {
  const sum = amounts.reduce((all, amount) => all + amount, 0);
  return amounts.length > 2 ? (amounts.find((amount) => amount * 2 === sum) ?? sum) : sum;
}

const ORDINALS = new Map<string, number>([
  ...list(1, "first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth"),
  ...also(30, "thirtieth"),
  ...list(1, "पहली दूसरी तीसरी चौथी पांचवी छठी सातवी आठवी नौवी दसवी"),
  ...list(1, "पहला दूसरा तीसरा चौथा पांचवां छठा सातवां आठवां नौवां दसवां"),
  ...list(1, "ఒకటో రెండో మూడో నాలుగో ఐదో ఆరో ఏడో ఎనిమిదో తొమ్మిదో పదో పదకొండో పన్నెండో పదమూడో పద్నాలుగో పదిహేనో పదహారో పదిహేడో పద్దెనిమిదో పంతొమ్మిదో ఇరవయ్యో"),
  ...also(30, "ముప్పయ్యో"),
].map(([word, value]) => [plain(word), value]));
const LAST_DAY = /\b(last (day|date)|end of|month end)\b|आखिरी|आखिर|महीने के अंत|నెలాఖరు|నెల చివర|చివరి (రోజు|తేదీ)/;

/** What is left of 1st or 1వ once the number is split off. */
const DAY_ENDING = /^(st|nd|rd|th|వ|न|न्|వన)$/;

/** A day of the month, 1 to 31. The end of the month is 31, which the engine moves to a short month's last day. */
export function readDay(text: string): number | null {
  if (saysMinus(text)) return null;
  const said = plain(text);
  if (LAST_DAY.test(said)) return 31;
  const words = split(said.replace(/\b20\d\d\b/g, " ")).flatMap((word) => {
    // 1వ and 1st are split into a number and an ending, which says nothing more.
    if (DAY_ENDING.test(word)) return [];
    const nth = ORDINALS.get(word);
    return nth === undefined ? [word] : [String(nth)];
  });
  // "Twenty fifth": the ending was the last part of the number.
  const tens = words.findIndex((word, i) => [20, 30].includes(NUMBERS.get(word) ?? 0) && /^\d$/.test(words[i + 1] ?? ""));
  if (tens >= 0) words.splice(tens, 2, String(NUMBERS.get(words[tens])! + Number(words[tens + 1])));
  // A date can be just "one", which is only a filler in an amount.
  const only = words.filter((word) => ONE.has(word) || NUMBERS.has(word) || /^\d+$/.test(word));
  const found = only.length === 1 && ONE.has(only[0]) ? { amounts: [1] } : amountsIn(words.join(" "));
  if (!found || found.amounts.length !== 1) return null;
  const [day] = found.amounts;
  return Number.isInteger(day) && day >= 1 && day <= 31 ? day : null;
}

const DATE_WORD = /^(date|तारीख|తేదీ)/;

/** Every day of the month a whole sentence could mean. Amounts such as "12 thousand" aren't days. */
export function daysIn(text: string): number[] {
  const days: number[] = LAST_DAY.test(plain(text)) ? [31] : [];
  let run: string[] = [];
  const close = (next = "") => {
    // "A bike" isn't the first. "एक तारीख" is.
    const filler = run.length === 1 && ONE.has(run[0]) && !DATE_WORD.test(next);
    const day = run.length === 0 || filler || run.some(unitOf) ? null : readDay(run.join(" "));
    if (day !== null) days.push(day);
    run = [];
  };
  for (const word of split(text)) {
    const last = ORDINALS.has(word) || (run.length > 0 && DAY_ENDING.test(word));
    if (last || unitOf(word) || NUMBERS.has(word) || ONE.has(word) || /^\d+(\.\d+)?$/.test(word)) run.push(word);
    else close(word);
    if (last) close();
  }
  close();
  return days;
}

/** Whether someone says they have none of something: "no EMIs". The "no, no" of a correction doesn't count. */
export function saysNone(text: string): boolean {
  const about = (word?: string) =>
    word !== undefined && !NONE.test(word) && !unitOf(word) && !NUMBERS.has(word) && !ONE.has(word) && !/^\d|^(rupee|రూపాయ|रुप)/.test(word);
  const words = split(text);
  return words.some((word, i) => NONE.test(word) && (about(words[i - 1]) || about(words[i + 1])));
}

/** Words around a goal that aren't its name. */
const FILLER = new RegExp(`^(${[
  "i", "i'm", "im", "am", "want", "to", "buy", "for", "a", "an", "the", "my", "new", "saving", "save", "is", "it", "it's", "its", "costs?", "about", "around", "rupees?", "of", "need", "will", "be", "would", "like", "and",
  "मैं", "मुझे", "मेरा", "मेरी", "एक", "के", "लिए", "की", "का", "को", "है", "हूं", "हूँ", "रुपये", "रुपए", "रुपया", "चाहिए", "लेना", "लेनी", "खरीदना", "खरीदनी", "करीब", "लगभग", "बचत", "कर", "रहा", "रही",
  "నేను", "నాకు", "నా", "ఒక", "కోసం", "కొనాలి", "కొనాలని", "కొనాలనుకుంటున్నాను", "కావాలి", "రూపాయలు", "రూపాయల", "రూపాయలకి", "సుమారు", "సుమారుగా", "దాదాపు", "దాచుకుంటున్నాను", "ఉంది", "అవుతుంది", "కి",
].map(plain).join("|")})$`);
const MOST_NAME_WORDS = 3;

/** What it is and what it costs. The name is empty when it can't be told apart from the rest of the sentence. */
export function readGoal(text: string): { name: string; cost: number } | "none" | null {
  const cost = readAmount(text);
  if (cost === "none") return "none";
  if (cost === null) return null;
  const words = amountsIn(text)!.rest.filter((word) => !FILLER.test(word));
  const said = text.normalize("NFC").split(/\s+/).map((word) => word.replace(/^[^\p{L}\p{M}\d]+|[^\p{L}\p{M}\d]+$/gu, ""));
  // As they said it, not as it was made plain for reading.
  const name = words.map((word) => said.find((own) => plain(own) === word) ?? word);
  return { cost, name: name.length <= MOST_NAME_WORDS ? name.join(" ") : "" };
}
