import type { Language } from "@/i18n";
import { parseMonthPeriod } from "@/documents/normalize";
import { figureAsked, monthNamed, ON_A_RETURN, TAX_TAKEN, yearNamed } from "@/documents/payslip-figures";
import type { BreakType } from "@/lib/money/breaks";
import { addDays, type ISODate } from "@/lib/money/dates";
import type { DispatchRequest } from "@/lib/money/dispatch-check";
import type { Picture } from "./answer-picture";
import { coversPrice, outlastsPay, type PurchaseRequest, type Purpose } from "@/lib/money/purchase";
import type { Dated, Recurring } from "@/lib/money/types";
import { paperField } from "../app/payslip";
import type { PaperField, Turn } from "../app/store";
import { DAY, isExactly, readDays } from "./named-day";

/**
 * What a question asks for. The answer cards run src/lib/money on it, so no amount comes from a reader.
 *
 * POST /api/agent/turn reads questions with AI (see live.ts). `understand` below only spots words and numbers.
 * It is used when AI isn't available, and the page says so.
 */
export type Understood =
  | { tool: "purchase"; inputs: PurchaseRequest; wantsEmi: boolean }
  | { tool: "break"; inputs: { type: BreakType; amount: number; allowReserve?: boolean; allowGoals?: boolean } }
  | { tool: "savings" | "forecast" | "unknown" }
  | { tool: "goals"; goalId?: string }
  | { tool: "bill"; itemId: string }
  | { tool: "document"; field: PaperField; paperId?: string; month?: string; year?: string }
  | { tool: "expense"; draft: ExpenseDraft }
  | { tool: "clarify"; about: Clarify; choices: number[] }
  /** Only words, in the turn's reply. Keep dispatch inputs for confirmation and follow-ups. */
  | { tool: "message"; dispatch?: DispatchInputs; picture?: Picture }
  | { tool: "failed"; code: Failure; canRetry: boolean; transcript?: string };

export type DispatchInputs = DispatchRequest;

export type Failure = "interrupted" | "offline" | "model" | "general" | "tooLong";

export interface Reply {
  text: string;
  language: Language;
  /** The page's language, when they chose to be answered in another one. */
  askedOn?: Language;
  /** Signed copy that POST /api/agent/speak will read aloud. */
  speech?: string;
  /** It is a question for the person. */
  asks?: boolean;
}

export interface ExpenseDraft {
  amount: number;
  category: string;
  date: ISODate;
}

type Clarify =
  | { missing: "price"; payOn?: ISODate }
  | { missing: "need"; type: BreakType }
  | { missing: "spent"; draft: ExpenseDraft }
  | { missing: "purpose"; amount: number };

const numberWords: Record<string, number> = {
  दस: 10,
  बीस: 20,
  तीस: 30,
  चालीस: 40,
  पचास: 50,
  పది: 10,
  ఇరవై: 20,
  ముప్పై: 30,
  నలభై: 40,
  యాభై: 50,
};
const MAX_EMI_MONTHS = 120;

/** Lower case, Western digits, and "40k", "2 lakh" or "నలభై వేల" written out in full. */
export function normalise(text: string): string {
  let result = text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x966))
    .replace(/[౦-౯]/g, (digit) => String(digit.charCodeAt(0) - 0xc66))
    .replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x9e6));
  for (const [word, value] of Object.entries(numberWords))
    result = result.replace(new RegExp(`${word}(?=\\s*(हज|వేల|వేలు|లక్ష|लाख))`, "g"), String(value));
  const times = (factor: number) => (_: string, value: string) => String(Math.round(Number(value) * factor));
  return result
    .replace(/(\d),(?=\d)/g, "$1")
    .replace(/(\d+(?:\.\d+)?)\s*(lakhs?|lacs?|लाख|లక్షల?)/g, times(1_00_000))
    .replace(/(\d+(?:\.\d+)?)\s*(k\b|thousand|हज़ार|हज़ार|हजार|వేలు|వేల|వెయ్యి)/g, times(1_000));
}

const words = {
  emi: /\bemi\b|instal|ईएमआई|ఈఎంఐ/,
  paper: /basic pay|basic salary|rent allowance|\bhra\b|\btds\b|\be?pf\b|provident|professional tax|(gross|net) (pay|salary)|deductions|pay ?slip|take.?home|टीडीएस|पीएफ|टी डी एस|ग्रॉस|पे ?स्लिप|టిడిఎస్|టీడీఎస్|పీఎఫ్|గ్రాస్|मूल वेतन|बेसिक|బేసిక్|పే ?స్లిప్/,
  emergency: /hospital|emergency|accident|surgery|medical|अस्पताल|इमरजेंसी|ఆసుపత్రి|అత్యవసర|ఎమర్జెన్సీ/,
  urgent: /repair|urgent|broke|broken|fees?\b|fix my|must pay/,
  treat: /\btrip\b|holiday|vacation|party|treat|concert/,
  spent: /\bspent\b|\bpaid\b|i bought|just bought|खर्च हु|खर्च कि|ఖర్చు అయ|ఖర్చు చేశ/,
  buy: /\bbuy\b|afford|purchase|get a |ख\u093c?रीद|खरेदी|కొన|(?<![\p{L}\p{M}])కొంట[ేాు]|కొను|வாங்க|ಖರೀದಿ|വാങ്ങ|কিন|ખરીદ|ਖਰੀਦ|କିଣ/u,
  save: /\bsave\b|saving|cut back|cut down|give up|spend less|reduce|बचत|पैसे बचा|పొదుపు|తగ్గించ/,
  goal: /goal|when (will|can) i|reserve|लक्ष्य|లక్ష్య|టార్గెట్/,
  /** "Will the rent and the EMI be covered?" */
  bills: /(?:किराय|किस्त|बिल|\bemi\b).{0,30}निकल (?:जाए|पाए)|(?:అద్దె|బిల్లు|\bemi).{0,40}సరిపోతుంద/,
  future: /next month|okay|ok\b|run out|balance|enough|how much can i|free to spend|spare|can i spend|खर्च कर सक|ఖర్చు చేయొచ్చు|ఖర్చు చేయగల|ఖర్చు పెట్టొచ్చు|ठीक|ఇబ్బంది|వచ్చే నెల|अगले महीने/,
};

/** "spent 320 on dinner yesterday" into a category and a date. */
export function readExpense(text: string, today: ISODate): Pick<ExpenseDraft, "category" | "date"> {
  const categories: [string, RegExp][] = [
    ["eating-out", /dinner|lunch|breakfast|food|restaurant|coffee|tea|snack|swiggy|zomato|खाने|खाना|భోజన|తిండి/],
    ["groceries", /grocer|vegetable|milk|rice|kirana|सब्ज|కూరగాయ/],
    ["transport", /\bauto\b|cab\b|metro|petrol|\bbus\b|uber|\bola\b|fuel|train|पेट्रोल|పెట్రోల్/],
    ["shopping", /cloth|shirt|shoe|shopping|dress|amazon|flipkart/],
  ];
  const daysAgo = /day before yesterday|परसों|మొన్న/.test(text) ? 2 : /yesterday|कल|నిన్న/.test(text) ? 1 : 0;
  return {
    category: categories.find(([, pattern]) => pattern.test(text))?.[0] ?? "other",
    date: addDays(today, -daysAgo),
  };
}

/** Take the first match out of the text, so its number isn't read again as the price. */
function extract(text: string, pattern: RegExp): { value: number; rest: string } {
  const match = pattern.exec(text);
  if (!match) return { value: 0, rest: text };
  const number = match.slice(1).find((group) => group !== undefined && /^\d/.test(group)) ?? "0";
  return { value: Number(number), rest: text.replace(match[0], " ") };
}

function readAmounts(text: string) {
  const months = extract(text, /(\d+)\s*-?\s*(?:months?|mos?\b|महीन|నెలల|నెలలు|మాస)/);
  const years = months.value ? { value: 0, rest: months.rest } : extract(months.rest, /(\d+)\s*(?:years?|yrs?)\b/);
  const perMonth = extract(
    years.rest,
    /(\d+)\s*(?:rupees|rs\.?)?\s*(?:a|per|\/|each|every)\s*month|(?:\bemi\b|ईएमआई|ఈఎంఐ)\D{0,24}(\d{3,})/,
  );
  const cheaper = extract(perMonth.rest, /cheaper\D{0,30}(\d{2,})/);
  const numbers = [...cheaper.rest.matchAll(/\d+(?:\.\d+)?/g)].map(([n]) => Math.round(Number(n)));
  const emiMonths = Math.min(months.value || years.value * 12, MAX_EMI_MONTHS);
  return {
    amount: Math.max(0, ...numbers.filter((n) => n >= 10)),
    cheaper: cheaper.value,
    emi: emiMonths && perMonth.value ? { months: emiMonths, perMonth: perMonth.value, payToday: 0 } : undefined,
  };
}

/** The day someone wants to buy something. Undefined when they named none, and null when it isn't clear which day they mean. */
function readPayDay(text: string, plan: Pick<Context, "today" | "dated">): { payOn?: ISODate | null; rest: string } {
  const { days, rest } = readDays(text, plan);
  if (!days.length) return { rest: text };
  // "Can I buy a phone? My rent is due on 3 February" doesn't say when they would buy it.
  const sentences = rest.split(/[?!।]|(?<!\brs)\.(?!\d)/u);
  const together = !words.buy.test(rest) || sentences.some((sentence) => sentence.includes(DAY) && words.buy.test(sentence));
  const [date] = days;
  const clear = days.length === 1 && date !== null && together && isExactly(rest);
  return { payOn: !clear ? null : date > plan.today ? date : undefined, rest: rest.replaceAll(DAY, " ") };
}

export interface Context {
  today: ISODate;
  /** Payments on a date, which decide the week a weekday belongs to. */
  dated?: Dated[];
  /** Monthly pay and bills, to know whether pay lasts as long as an EMI. */
  recurring?: Recurring[];
  turns: Turn[];
  mentioned: { id: string; type: "goal" | "bill" | "paper" }[];
}

const PURPOSE_WORDS: [Exclude<Purpose, "buy">, RegExp][] = [
  ["go", /\btrips?\b|\btour\b|\btravel|vacation|holiday|\b(go|going) (to|on)\b|\bvisit\b|ట్రిప్|టూర్|యాత్ర|వెళ్|ट्रिप|टूर|घूमने|यात्रा|(?<![\p{L}\p{M}])जा(ना|ऊ|ए|ने| सक)/u],
  ["give", /\bgifts?\b|\bgive\b|wedding|donat|గిఫ్ట్|బహుమతి|పెళ్లి|ఇవ్వ|गिफ्ट|तोहफ|शादी|(?<![\p{L}\p{M}])दे(ना|ने| सक)/u],
  ["pay", /\bfees?\b|\bcourse\b|\bclass(es)?\b|ఫీజు|కోర్సు|फीस|कोर्स/u],
];
const BOUGHT = /\bbuy|purchase|ख\u093c?रीद|కొన|(?<![\p{L}\p{M}])కొంట[ేాు]|కొను/u;
/** What the money is for, from the question itself, when the AI hasn't said. "Buy" in the question always wins. */
export function purposeOf(question: string): Purpose | undefined {
  const text = question.toLowerCase();
  return BOUGHT.test(text) ? undefined : PURPOSE_WORDS.find(([, sign]) => sign.test(text))?.[0];
}

export function understand(question: string, { today, dated, recurring, turns, mentioned }: Context): Understood {
  const text = normalise(question);
  const previous = turns.at(-1)?.result;
  const last = turns.findLast((turn) => turn.result.tool === "purchase" || turn.result.tool === "break")?.result;
  const askedPrice = previous?.tool === "clarify" && previous.about.missing === "price";
  const buying = (words.buy.test(text) || askedPrice || last?.tool === "purchase") && !words.spent.test(text);
  // Read before the amounts, so 2027 or the 15th isn't taken for a price.
  const { payOn, rest } = buying ? readPayDay(text, { today, dated }) : { rest: text };
  const { amount, cheaper, emi } = readAmounts(rest);

  // An amount on its own answers the question we just asked.
  if (
    previous?.tool === "clarify" &&
    previous.about.missing !== "purpose" &&
    amount &&
    !words.buy.test(text) &&
    !words.spent.test(text)
  ) {
    const { about } = previous;
    if (about.missing !== "price") return answerClarify(about, amount);
    return payOn === null ? { tool: "unknown" } : answerClarify({ ...about, payOn: payOn ?? about.payOn }, amount);
  }

  if (words.paper.test(text) || TAX_TAKEN.test(text) || ON_A_RETURN.test(text) || mentioned.some((item) => item.type === "paper")) {
    const paperId = mentioned.find((item) => item.type === "paper")?.id;
    const month = parseMonthPeriod(question)?.start.slice(0, 7) ?? monthNamed(question);
    return { tool: "document", field: paperField(figureAsked(question)) ?? "net", paperId, month, year: yearNamed(question) };
  }

  const type = (["emergency", "urgent", "treat"] as const).find((kind) => words[kind].test(text));
  if (type)
    return amount
      ? { tool: "break", inputs: { type, amount } }
      : { tool: "clarify", about: { missing: "need", type }, choices: [5_000, 20_000, 80_000] };

  if (words.spent.test(text)) {
    const draft = { amount, ...readExpense(text, today) };
    return amount
      ? { tool: "expense", draft }
      : { tool: "clarify", about: { missing: "spent", draft }, choices: [100, 300, 1_000] };
  }

  const asksEmi = words.emi.test(text);
  if (amount && (words.buy.test(text) || (asksEmi && last?.tool !== "purchase"))) {
    if (payOn === null) return { tool: "unknown" };
    const cheaperPrice = cheaper && cheaper < amount ? cheaper : undefined;
    // Instalments that don't add up to the price were misread or mistyped, so the person is asked for them.
    // One that runs past the pay in the plan can't be checked, so they are asked for a shorter one.
    const real = emi && coversPrice(emi, amount) && !outlastsPay({ today, dated, recurring }, emi) ? emi : undefined;
    return { tool: "purchase", inputs: { price: amount, purpose: purposeOf(text), emi: real, cheaperPrice, payOn }, wantsEmi: asksEmi && !real };
  }

  const bill = mentioned.find((item) => item.type === "bill");
  if (bill && !amount) return { tool: "bill", itemId: bill.id };
  if (mentioned.some((item) => item.type === "goal") && !amount) return { tool: "goals" };

  if (words.buy.test(text) && !amount) {
    if (payOn === null) return { tool: "unknown" };
    return { tool: "clarify", about: { missing: "price", payOn }, choices: [10_000, 40_000, 1_00_000] };
  }
  if (words.goal.test(text) && /when|कब|ఎప్పుడు/.test(text) && !amount) return { tool: "goals" };
  if (words.save.test(text)) return { tool: "savings" };
  if (words.goal.test(text) && !amount) return { tool: "goals" };
  if (words.future.test(text) || words.bills.test(text)) return { tool: "forecast" };

  // "What if it costs 30,000?" changes the last question.
  if (last?.tool === "purchase" && (amount || emi || cheaper)) {
    if (payOn === null) return { tool: "unknown" };
    const price = amount || last.inputs.price;
    const lower = cheaper || last.inputs.cheaperPrice;
    const nextEmi = emi ?? (amount ? undefined : last.inputs.emi);
    const real = nextEmi && coversPrice(nextEmi, price) && !outlastsPay({ today, dated, recurring }, nextEmi) ? nextEmi : undefined;
    return {
      tool: "purchase",
      inputs: {
        price,
        purpose: purposeOf(text) ?? last.inputs.purpose,
        emi: real,
        cheaperPrice: lower && lower < price ? lower : undefined,
        payOn: payOn ?? last.inputs.payOn,
      },
      wantsEmi: nextEmi !== undefined && !real,
    };
  }
  if (last?.tool === "break" && amount) return { tool: "break", inputs: { ...last.inputs, amount } };
  if (amount) return { tool: "clarify", about: { missing: "purpose", amount }, choices: [] };
  return { tool: "unknown" };
}

export function answerClarify(about: Exclude<Clarify, { missing: "purpose" }>, amount: number): Understood {
  if (about.missing === "price") return { tool: "purchase", inputs: { price: amount, payOn: about.payOn }, wantsEmi: false };
  if (about.missing === "need") return { tool: "break", inputs: { type: about.type, amount } };
  return { tool: "expense", draft: { ...about.draft, amount } };
}
