import { formatDate, formatMoney, translate, type Language } from "@/i18n";
import { financeAnswer, upcomingAnswer } from "@/i18n/financeAnswers";
import { addMonths, monthlyDates, type ISODate } from "@/lib/money/dates";
import { dispatchCheck, type DispatchRequest } from "@/lib/money/dispatch-check";
import { explainBalance } from "@/lib/money/explain";
import { HORIZON_MONTHS } from "@/lib/money/forecast";
import { slowWeekCheck } from "@/lib/money/slow-week-check";
import type { Dated, MoneyState } from "@/lib/money/types";
import type { Turn } from "../app/store";
import type { Picture } from "./answer-picture";
import { DAY, plain, readDays } from "./named-day";
import { normalise, understand, type Context } from "./understand";

/**
 * Answers a few questions about dated payments and weekly pay without AI, with the assistant's own calculations and sentences.
 *
 * Every word of the question has to be one of these. A word that isn't listed, such as "not", "half" or "loan",
 * may change what is being asked, so the question is left unanswered instead of guessed at.
 */
type Meaning =
  /** Opens a clause: "if the buyer pays". */
  | "if"
  /** Closes one: "ग्राहक पैसे दे तो", "కస్టమర్ కడితే". */
  | "then"
  /** Opens a question: "can I", "does payroll". */
  | "ask"
  | "can" | "will" | "pay" | "clear" | "everyone" | "payroll" | "buyer" | "supplier" | "howMuch" | "now" | "by" | "what"
  | "slow" | "week" | "work" | "when" | "tightest" | "which" | "held" | "day" | "filler";

const vocabulary: [Meaning[], string][] = [
  [["day"], DAY],
  // English
  [["if"], "if|suppose"],
  [["can", "ask"], "can|could"],
  [["will", "ask"], "will|would"],
  [["ask"], "do|does"],
  [["can"], "able|enough|afford"],
  [["pay"], "pay|pays|paid|paying"],
  [["clear"], "clear|clears|cover|covered"],
  [["everyone"], "everyone|everybody"],
  [["payroll"], "payroll|salary|salaries|wages|staff|employees|workers|team"],
  [["buyer"], "buyer|customer|client"],
  [["supplier"], "supplier|vendor"],
  [["howMuch"], "howmuch|most|maximum"],
  [["what"], "what"],
  [["now"], "now|today"],
  [["by"], "by"],
  [["slow"], "slow|slower|quiet"],
  [["week"], "week"],
  [["work"], "work|orders|deliveries|business"],
  [["when"], "when"],
  [["tightest"], "tightest|lowest"],
  [["which"], "which"],
  [["held"], "hold|held|stuck"],
  [["filler"], "i|we|my|our|me|us|is|are|the|a|an|to|for|in|on|it|its|this|still|be|get|have|has|money|payment|balance|happens|happen|please|all"],
  // Hindi, without the dot under letters
  [["if"], "अगर|यदि"],
  [["then"], "तो"],
  [["ask"], "क्या"],
  [["can"], "सक(?:ता|ती|ते|ूँगा|ूंगा|ूँगी|ूंगी|ेंगे)|पा(?:ऊँगा|ऊंगा|ऊँगी|ऊंगी|एँगे|एंगे)"],
  [["pay"], "दे|दें|देता|देती|देते|देना|दिए|दिया|भुगतान"],
  [["clear"], "निकल"],
  [["everyone"], "सबको|सबका|सबकी|सभी"],
  [["payroll"], "सैलरी|वेतन|तनख्वाह|स्टाफ|कर्मचारियों"],
  [["buyer"], "ग्राहक|खरीदार|कस्टमर|बायर"],
  [["supplier"], "सप्लायर"],
  [["howMuch"], "कितना|कितने|कितनी"],
  [["now"], "अभी|अब|आज"],
  [["slow"], "कम|धीमा|धीमी|धीमे|मंदा|मंदी"],
  [["week"], "हफ्ते|हफ्ता|सप्ताह"],
  [["work"], "काम|ऑर्डर|कमाई"],
  [["when"], "कब"],
  [["tightest"], "तंगी"],
  [["which"], "कौन|कौनसा|कौनसी"],
  [["held"], "अटका|अटकी|अटके|रुका|रुकी"],
  [["filler"], "मैं|मुझे|हम|मेरा|मेरी|मेरे|अपने|को|का|की|के|पैसे|पैसा|पैसों|पेमेंट|कर|करे|करें|हूँ|हूं|हैं|है|हो|होगी|होगा|जाए|जाएगी|जाएगा|जाएँगी|जाएंगी|जाएंगे|इस|यह|ये|मिला|मिले|हुआ|रहा|सबसे|ज्यादा|सा|सी"],
  // Telugu
  [["then"], "ఇస్తే|కడితే|చెల్లిస్తే|వస్తే|చేస్తే|ఉంటే|అయితే"],
  [["slow", "then"], "తగ్గితే|తక్కువైతే"],
  [["can", "pay"], "(?:ఇవ్వ|కట్ట|చెల్లించ)(?:గలనా|గలను|గలమా|గలం|ొచ్చా|ొచ్చు|వచ్చా|వచ్చు)"],
  [["everyone"], "అందరికీ|అందరికి"],
  [["payroll"], "జీతం|జీతాలు|జీతాలకు|జీతాలకి|స్టాఫ్కి|సిబ్బందికి"],
  [["buyer"], "కస్టమర్|కొనుగోలుదారు|కొనుగోలుదారుడు|బయ్యర్"],
  [["supplier"], "(?:సప్లయర్|సప్లైయర్)(?:కి|కు)?"],
  [["howMuch"], "ఎంత"],
  [["now"], "ఇప్పుడు|ఈరోజు"],
  [["slow"], "తక్కువ|తక్కువగా|డల్గా|స్లోగా"],
  [["week"], "వారం"],
  [["work"], "పని|ఆర్డర్లు|సంపాదన"],
  [["when"], "ఎప్పుడు"],
  [["which"], "ఏ"],
  [["held"], "ఆగి|ఆగింది"],
  [["filler"], "నేను|మేము|నా|మా|కి|కు|ఈ|డబ్బు|డబ్బులు|పేమెంట్|బాగా|రోజు|ఉండే|ఉంది|ఇంకా"],
];
const known = vocabulary.map(([meanings, words]) => ({ meanings, pattern: new RegExp(`^(?:${plain(words)})$`, "u") }));

/** The money would go the other way: "if I pay the buyer", "can everyone pay", "ग्राहक को पैसे दे", "सप्लायर कितना दे सकता है". */
const backwards = new RegExp([
  String.raw`\bpa(?:y|ys|id|ying) (?:to )?(?:the |my |our |a )?(?:buyer|customer|client)\b`,
  String.raw`\b(?:everyone|everybody|staff|employees|workers|team|supplier|vendor) pays?\b`,
  String.raw`(?:ग्राहक|खरीदार|कस्टमर|बायर) को(?![\p{L}\p{M}])`,
  String.raw`सप्लायर(?! को(?![\p{L}\p{M}]))`,
].join("|"), "u");

const split = (text: string): string[] => text.match(/[^\s?!.,;:।"“”-]+/gu) ?? [];

/** What each word of the question means, or undefined when one of them isn't known here. */
function readWords(rest: string): Meaning[][] | undefined {
  if (backwards.test(rest)) return;
  const text = rest.replace(/['’]s(?!\p{L})/gu, "").replace(/['’]/g, "").replace(/\bhow much\b/g, "howmuch");
  const words = split(text).map((word) => known.find(({ pattern }) => pattern.test(word))?.meanings);
  return words.length && words.every((word) => word !== undefined) ? words : undefined;
}

/**
 * "What payments are coming up?" has its own short list, with the same rule. Words that add nothing to the other questions
 * change this one: "the balance for my next payment", "आगे सबसे ज़्यादा पेमेंट".
 */
const comingUp = {
  payment: "payment|payments|पेमेंट|भुगतान|పేమెంట్|పేమెంట్లు|చెల్లింపులు",
  soon: "comingup|upcoming|next|आगे|आने|अगला|अगले|త్వరలో|రాబోయే|తర్వాతి",
  which: "what|which|कौन|कौनसा|कौनसे|ఏ|ఏవి|ఏమిటి|ఏంటి",
  filler: "are|is|the|my|our|do|i|we|have|से|सा|वाला|वाले|मेरा|मेरे|हमारे|है|हैं|నా|మా|ఉంది|ఉన్నాయి",
};
const comingUpWords = Object.values(comingUp).map((words) => new RegExp(`^(?:${plain(words)})$`, "u"));

function asksWhatIsComingUp(rest: string): boolean {
  const words = split(rest.replace(/\bcoming up\b/g, "comingup"));
  const [payment, soon, which] = comingUpWords;
  return words.every((word) => comingUpWords.some((pattern) => pattern.test(word)))
    && [payment, soon, which].every((pattern) => words.some((word) => pattern.test(word)));
}

const MOST_LISTED = 4;

/** The next payments in and out. Anything dated today or earlier is already in the balance, as in the forecast. */
function nextPayments({ today, recurring, dated = [] }: MoneyState): Omit<Dated, "id">[] {
  const last = addMonths(today, HORIZON_MONTHS);
  const monthly = recurring.flatMap(({ name, direction, amount, day, endsOn }) =>
    monthlyDates(today, endsOn && endsOn < last ? endsOn : last, day).map((date) => ({ name, direction, amount, date })));
  return [...dated.filter(({ date }) => date > today), ...monthly]
    .toSorted((a, b) => a.date.localeCompare(b.date))
    .slice(0, MOST_LISTED);
}

/** "Does payroll clear | if the buyer pays Monday" and "కస్టమర్ సోమవారం కడితే | జీతాలు ఇవ్వగలనా". */
function clausesOf(words: Meaning[][]): Meaning[][][] {
  const clauses: Meaning[][][] = [[]];
  for (const word of words) {
    if (word.includes("if") || word.includes("ask")) clauses.push([]);
    clauses.at(-1)!.push(word);
    if (word.includes("then")) clauses.push([]);
  }
  return clauses.filter((clause) => clause.length > 0);
}

const has = (words: Meaning[][], ...wanted: Meaning[]) => wanted.every((meaning) => words.some((word) => word.includes(meaning)));
/** The question is about these things and nothing else. */
const only = (words: Meaning[][], ...allowed: Meaning[]) => words.every((word) => word.every((meaning) => meaning === "filler" || allowed.includes(meaning)));
const isCondition = (clause: Meaning[][]) => clause[0].includes("if") || (clause.length > 1 && clause.at(-1)!.includes("then"));

const PAYROLL = /payroll|salar|wage|staff|सैलरी|वेतन|జీత/i;
const SUPPLIER = /supplier|vendor|सप्लायर|సప్లయర్/i;

interface Asked {
  request: DispatchRequest;
  /** The one payment they asked the most for. */
  most?: string;
}

function readDispatch(words: Meaning[][], days: (ISODate | null)[], state: MoneyState): Asked | undefined {
  const upcoming = (state.dated ?? []).filter(({ date }) => date > state.today).toSorted((a, b) => a.date.localeCompare(b.date));
  const named = (pattern: RegExp) => ({ id, name, direction }: Dated) => direction === "out" && pattern.test(`${id} ${name}`);
  const payday = upcoming.find(named(PAYROLL))?.date;
  if (!payday) return;

  // "What can I pay the supplier now?"
  if (has(words, "supplier", "can", "pay") && (has(words, "howMuch") || has(words, "what"))) {
    const [supplier, another] = upcoming.filter(named(SUPPLIER));
    const clear = only(words, "supplier", "can", "ask", "pay", "howMuch", "what", "now") && supplier && !another && supplier.date <= payday;
    return clear ? { request: { date: payday }, most: supplier.id } : undefined;
  }

  // Which day goes with which clause.
  let next = 0;
  const clauses = clausesOf(words).map((clause) => ({ words: clause, days: clause.filter((word) => word.includes("day")).map(() => days[next++]) }));
  const buyer = clauses.find((clause) => has(clause.words, "buyer"));
  const others = clauses.filter((clause) => clause !== buyer);
  const said = others.flatMap((clause) => clause.days);
  // Payroll is due on one day, so "everyone" on any other day is a different question.
  if (said.length > 1 || said.some((date) => date !== payday)) return;
  const main = others.flatMap((clause) => clause.words);

  // "What if the buyer pays Thursday?"
  if (buyer) {
    const income = upcoming.filter(({ direction }) => direction === "in");
    const [date] = buyer.days;
    const clear = isCondition(buyer.words) && only(buyer.words, "if", "then", "buyer", "pay", "day") && buyer.days.length === 1 && date && income.length === 1;
    // The rest is either nothing, or whether payroll can be paid.
    const fits = only(main, "what", "then", "ask", "can", "will", "pay", "clear", "everyone", "payroll", "day")
      && (only(main, "what", "then") || asksIfPaid(main));
    return clear && fits ? { request: { date: payday, changes: [{ id: income[0].id, date, released: true }] } } : undefined;
  }

  // "Can I pay everyone Friday?" Without a day, only payroll says which day is meant.
  const clear = only(main, "ask", "can", "will", "pay", "clear", "everyone", "payroll", "day", "by") && asksIfPaid(main);
  return clear && (said.length === 1 || has(main, "payroll")) ? { request: { date: payday } } : undefined;
}

const asksIfPaid = (words: Meaning[][]) =>
  (has(words, "everyone") || has(words, "payroll")) && (has(words, "can") || has(words, "clear") || has(words, "will", "pay"));

type Answer = Pick<Turn, "result" | "reply">;

/** Undefined when it isn't one of these questions, or the plan doesn't say enough. */
function answerPlanQuestion(question: string, state: MoneyState, language: Language): Answer | undefined {
  const { days, rest } = readDays(normalise(question), state);
  const answer = (text: string, picture?: Picture, dispatch?: DispatchRequest) => ({
    result: { tool: "message" as const, ...(dispatch && { dispatch }), ...(picture && { picture }) }, reply: { text, language },
  });

  // "What payments are coming up?"
  if (asksWhatIsComingUp(rest)) {
    const payments = nextPayments(state);
    return payments.length ? answer(upcomingAnswer(payments, language)) : undefined;
  }

  const words = readWords(rest);
  if (!words) return;

  // "What if this week is slow?"
  if (has(words, "slow", "week") && only(words, "slow", "week", "work", "if", "then", "what", "ask") && clausesOf(words).some((clause) => has(clause, "slow") && isCondition(clause))) {
    const week = slowWeekCheck(state);
    return week ? answer(financeAnswer("check_slow_week", week, language), { kind: "slowWeek" }) : undefined;
  }

  // "When will money be tightest?"
  if (has(words, "when") && (has(words, "tightest") || has(words, "slow")) && only(words, "when", "tightest", "slow", "will", "ask")) {
    const { date, lowestThatDayBeforeIncome, minimumBalance } = explainBalance(state);
    return answer(translate(language, "okWhy", {
      a: formatMoney(lowestThatDayBeforeIncome), d: formatDate(date, language), m: formatMoney(minimumBalance),
    }));
  }

  // "Which payment is still on hold?"
  if (has(words, "which", "held") && only(words, "which", "held", "now", "ask")) {
    const held = (state.dated ?? []).filter((item) => item.direction === "in" && item.held);
    return held.length ? answer(held.map(({ name, amount }) => translate(language, "dayHeld", { n: name, a: formatMoney(amount) })).join(" ")) : undefined;
  }

  const asked = readDispatch(words, days, state);
  if (!asked) return;
  const check = dispatchCheck(state, asked.request);
  if (check.status !== "ok") return;
  const { facts } = check;
  const most = facts.mostToPayIfOnlyOneIsLowered.filter(({ id }) => !asked.most || id === asked.most);
  return answer(financeAnswer("check_dispatch", { ...facts, mostToPayIfOnlyOneIsLowered: most }, language),
    { kind: "dispatch", request: asked.request }, asked.request.changes && asked.request);
}

/** The answer to a question that AI didn't read: a written one where there is no card, otherwise the card that fits. */
export function answerInWords(
  question: string,
  { state, language, turns, mentioned }: Pick<Context, "turns" | "mentioned"> & { state: MoneyState; language: Language },
): Answer {
  const planned = mentioned.length ? undefined : answerPlanQuestion(question, state, language);
  return planned ?? { result: understand(question, { today: state.today, dated: state.dated, recurring: state.recurring, turns, mentioned }) };
}
