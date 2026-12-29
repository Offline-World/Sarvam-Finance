import { amountsIn, EVERY_DAY, EVERY_WEEK, parts, plain, saysNone } from "./heard";
import type { Step } from "./plan";

/** Signs that an amount said earlier was wrong. */
const TAKEN_BACK = /\bsorry\b|\bactually\b|\bi mean\b|\bi meant\b|\brather\b|\bcorrection\b|\bmistake(nly)?\b|\bmisspoke\b|\bwrong(ly)?\b|\bnot \d|\bno,? no\b|\d no,? \d|పొరపాట|తప్పు|సారీ|కాదు|नहीं,? नहीं|गलत|सॉरी|माफ|मतलब/;

/**
 * The amount someone ended on after correcting themselves, as words the question can read: "2000", or "50 a day".
 * Undefined when nothing was corrected, and null when it isn't clear what they ended on.
 */
export function correctedTo(text: string): string | null | undefined {
  if (!TAKEN_BACK.test(plain(text))) return undefined;
  const pieces = parts(text).map((part) => ({ part: plain(part), found: amountsIn(part) }));
  if (pieces.some(({ found }) => !found)) return null;
  const said = pieces.flatMap(({ found }) => found!.amounts);
  if (said.length < 2) return undefined;
  const { part } = pieces.findLast(({ found }) => found!.amounts.length > 0)!;
  return `${said.at(-1)}${EVERY_DAY.test(part) ? " a day" : EVERY_WEEK.test(part) ? " a week" : ""}`;
}

/** Words that say what an amount is for. Only clear ones: "food" alone could be groceries. */
const TOPICS: [Step, RegExp][] = [
  ["pay", /\bsalary\b|జీతం|శాలరీ|सैलरी|वेतन|तनख/],
  ["minimum", /minimum|మినిమమ్|కనీసం|मिनिमम|कम से कम/],
  ["balance", /\bbank\b|\bbalance\b|బ్యాంక్|బ్యాలెన్స్|बैंक|बैलेंस/],
  ["rent", /\brent\b|అద్దె|किराय/],
  ["power", /electric|internet|wi-?fi|broadband|current bill|కరెంట|విద్యుత్|ఇంటర్నెట్|वाईफाई|बिजली|इंटरनेट/],
  ["emi", /\bemis?\b|\bloan|ఈఎంఐ|లోన్|ईएमआई|किस्त|लोन/],
  ["groceries", /grocer|vegetable|కిరాణా|కూరగాయ|राशन|किराना|सब्जी/],
  ["transport", /travel|transport|petrol|\bfuel\b|\bauto\b|\bbus\b|\bcab\b|\bmetro\b|ప్రయాణ|రవాణా|పెట్రోల్|ఆటో|బస్సు|पेट्रोल|आने.?जाने|सफर|यात्रा/],
  ["eatingOut", /eating out|restaurant|swiggy|zomato|బయట తిన|బయట తిండి|రెస్టారెంట్|बाहर (का )?खा|रेस्टोरेंट/],
  ["otherSpending", /shopping|recharge|clothes|షాపింగ్|రీచార్జ్|రీఛార్జ్|బట్టలు|शॉपिंग|रिचार्ज|कपड़े|कपडे/],
];
const AND = /\s+(?:and|plus|और|మరియు|ఇంకా)\s+/i;
/** Every EMI and every other expense is about something, such as an auto loan or a bus pass. Those words don't make it another answer. */
const NAMES_THINGS: Partial<Record<Step, readonly Step[]>> = {
  emi: ["transport", "otherSpending", "eatingOut"],
  otherSpending: ["transport", "eatingOut", "groceries", "power", "emi"],
};

const topicsOf = (words: string): Step[] => {
  const found = TOPICS.filter(([, sign]) => sign.test(words)).map(([step]) => step);
  // "Minimum balance" isn't what is in the bank.
  return found.includes("minimum") ? found.filter((step) => step !== "balance") : found;
};
const others = (asked: Step, words: string) => topicsOf(words).filter((step) => step !== asked && !NAMES_THINGS[asked]?.includes(step));

/** Whether any of it is about another question. */
export const namesAnother = (asked: Step, text: string): boolean => others(asked, plain(text)).length > 0;

const pieces = (text: string) => parts(text).flatMap((part) => part.split(AND));

/**
 * An answer with amounts for other questions, with the words for each: "3000 for travel and 1000 for shopping". It can also be
 * only about another question: "my bank balance is 3 lakhs", when the salary was asked.
 * Undefined when it is all about the question asked, and null when it isn't clear which amount is for what.
 */
export function byTopic(asked: Step, text: string): Partial<Record<Step, string>> | null | undefined {
  const found: Partial<Record<Step, string>> = {};
  /** "For shopping, 1000": what the next amount is for. */
  let coming: Step | undefined;
  for (const piece of pieces(text)) {
    const amounts = amountsIn(piece)?.amounts;
    const words = plain(piece);
    const other = others(asked, words);
    const own = topicsOf(words).includes(asked);
    if (!amounts || amounts.length === 0) {
      if (!saysNone(piece) && (own || other.length === 1)) coming = own ? asked : other[0];
      continue;
    }
    if (other.length > 0 && (amounts.length > 1 || (!own && other.length > 1))) return null;
    const step = own ? asked : (other[0] ?? coming ?? asked);
    coming = undefined;
    found[step] = found[step] === undefined ? piece : `${found[step]}, ${piece}`;
  }
  return Object.keys(found).some((step) => step !== asked) ? found : undefined;
}

/** Whether an amount was only ever said about something else: "salary 2 lakhs, bank balance 3 lakhs" doesn't make 3 lakhs the salary. */
export function saidOfAnother(step: Step, amount: number, text: string): boolean {
  const about = pieces(text).filter((piece) => amountsIn(piece)?.amounts.includes(amount));
  return about.length > 0 && about.every((piece) => {
    const topics = topicsOf(plain(piece));
    return amountsIn(piece)!.amounts.length === 1 && topics.length === 1 && topics[0] !== step;
  });
}
