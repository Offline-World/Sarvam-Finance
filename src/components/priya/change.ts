import { translate, type Language } from "@/i18n";
import { mostSaving } from "@/lib/money/most-saving";
import { DAYS_PER_MONTH } from "@/lib/money/savings";
import { moneyState } from "../app/plan";
import { sampleName } from "../app/sample-names";
import { afterPayday } from "@/lib/money/dates";
import { newId, setBalance, type AppState } from "../app/store";
import { amountsIn, plain, readAmount, readSpending, saysMinus } from "./heard";
import * as more from "./more-words";

/** One amount in the plan that can be changed. Everyday spending is shown for a month. */
export interface PlanLine {
  kind: "bill" | "habit" | "payout" | "payment" | "balance" | "goal" | "saving" | "minimum";
  id: string;
  name: string;
  amount: number;
}
/** What is being changed: a line that is there, or a new monthly bill. */
export type Target = PlanLine | { kind: "new"; name: string };
export type Change = { target: PlanLine; to: number } | { target: PlanLine; remove: true } | { target: { kind: "new"; name: string }; to: number };

/** Payments with a date. A rider's weekly payouts are one line, and a shop's are one each. */
function datedLines({ core, role }: AppState, language: Language): PlanLine[] {
  const coming = (core.dated ?? []).filter(({ date }) => date > core.today);
  if (role !== "delivery") return coming.map(({ id, name, amount }) => ({ kind: "payment", id, name: sampleName(name, language), amount }));
  const [next] = coming.filter(({ direction }) => direction === "in").sort((a, b) => a.date.localeCompare(b.date));
  return next ? [{ kind: "payout", id: "payout", name: translate(language, "filePayout"), amount: next.amount }] : [];
}

export function linesOf(app: AppState, language: Language): PlanLine[] {
  const { core } = app;
  const t = (key: Parameters<typeof translate>[1]) => translate(language, key);
  const month = (perDay: number) => Math.round(perDay * DAYS_PER_MONTH);
  return [
    ...datedLines(app, language),
    ...core.recurring.map(({ id, name, amount }): PlanLine => ({ kind: "bill", id, name, amount })),
    ...core.habits.map(({ id, name, perDay }): PlanLine => ({ kind: "habit", id, name: sampleName(name, language), amount: month(perDay) })),
    ...core.goals.map(({ id, name, target }): PlanLine => ({ kind: "goal", id, name, amount: target })),
    { kind: "balance", id: "balance", name: t("ownBalance"), amount: core.balance },
    // Only a plan with something to save for has a saving to change.
    ...(app.role === "me" ? [{ kind: "saving" as const, id: "saving", name: t("ownSaving"), amount: core.monthlySaving }] : []),
    { kind: "minimum", id: "minimum", name: t("minKeep"), amount: core.minimumBalance },
  ];
}

/** Different words for the same line. The first group that fits wins, so "minimum balance" isn't the bank balance. */
const MEANINGS: [(line: PlanLine) => boolean, ...RegExp[]][] = [
  [({ kind }) => kind === "minimum", /minimum|మినిమమ్|मिनिमम|कम से कम/, more.MEANS.minimum],
  [({ kind }) => kind === "payout", /payout|\bweek|\bpay\b|income|వారం|వారా|హఫ్తా|हफ्त|कमाई/, more.MEANS.week],
  [({ id }) => id === "payroll", /payroll|salar|wages|staff|జీతా|సిబ్బంది|वेतन|सैलरी|तनख/, more.MEANS.salary],
  [({ id }) => id === "advance", /supplier|advance|సప్లయర్|అడ్వాన్స్|सप्लायर|एडवांस/, more.MEANS.supplier],
  [({ id }) => id === "salary", /salary|\bpay\b|income|increment|hike|జీతం|జీతా|శాలరీ|सैलरी|वेतन|तनख/, more.MEANS.salary],
  [({ name }) => /^(rent|అద్దె|किराया)/i.test(name), /\brent\b|అద్దె|किराय/, more.MEANS.rent],
  [({ id }) => id === "power", /electric|internet|wi-?fi|\bcurrent bill\b|broadband|కరెంట|విద్యుత్|ఇంటర్నెట్|वाईफाई|बिजली|इंटरनेट/, more.MEANS.power],
  [({ name }) => /emi/i.test(name), /\bemis?\b|emi|இஎம்ஐ|ಇಎಂಐ|ഇഎംഐ|हप्त|কিস্তি|ইএমআই|હપ્ત|ਕਿਸ਼ਤ|କିସ୍ତି|ఈఎంఐ|ईएमआई|వాయిదా|किस्त/],
  [({ id }) => id === "groceries", /grocer|vegetable|కిరాణా|కూరగాయ|राशन|सब्जी|सब्ज़ी/, more.MEANS.groceries],
  [({ id }) => id === "transport", /travel|transport|petrol|\bauto\b|\bbus\b|ప్రయాణ|రవాణా|పెట్రోల్|ఆటో|पेट्रोल|आने.?जाने|सफर/, more.MEANS.travel],
  [({ id }) => id === "eating-out", /eating|\bfood\b|restaurant|బయట|తిండి|ఫుడ్|बाहर|खाना|खाने/, more.MEANS.food],
  [({ kind }) => kind === "saving", /\bsav(e|ing|ings)\b|పొదుపు|దాచు|बचत|बचा/, more.MEANS.saving],
  [({ kind }) => kind === "balance", /\bbank\b|balance|బ్యాంక్|బ్యాలెన్స్|बैंक|बैलेंस/, more.MEANS.bank],
  [({ kind }) => kind === "goal", /\bgoal\b|\btarget\b|టార్గెట్|लक्ष्य/, more.MEANS.goal],
];
const UP = /increas|increment|\bhike|raise|\brise|\brose\b|ఇంక్రిమెంట్|హైక్|इंक्रीमेंट|इन्क्रीमेंट|इंक्रिमेंट|हाइक|went up|gone up|\bmore\b|పెరిగ|పెంచ|ఎక్కువ|बढ|ज्यादा/;
const DOWN = /decreas|decrement|reduc|went down|gone down|\bless\b|\bcut\b|తగ్గ|తక్కువ|घट|\u0915\u092e(?=\s|$)/;
const TO = /\bto\b(?! (my|the|our|it|salary|pay|rent)\b)|\bis now\b|\bbecame\b|అయింది|అయ్యింది|అయిపోయింది|(\d|వేల|లక్షల)\s*కి(?=\s|$)|వేలకి|लाख तक|(?<!कम |ज्यादा )हो ग|\bतक\b| तक /;
/** "An increment of 50,000" is the rise itself, also in "50,000 ఇంక్రిమెంట్ అయింది". */
const THE_RISE = /\b(increment|hike|raise|rise) of\b|(increment|hike|ఇంక్రిమెంట్|హైక్|इंक्रीमेंट|इन्क्रीमेंट|इंक्रिमेंट|हाइक)\s*(అయింది|అయ్యింది|వచ్చింది|हो ग|हुआ|मिला)/;
const BY = /\bby\b/;
const STOP = /\bstop|remove|delete|cancel|\bclosed?\b|finished|no longer|don't have|ఆపేశ|ఆపేసా|ఆగిపో|తీసే|అయిపోయ|రద్దు|(?:^|\s)(లేదు|లేవు)|बंद|हटा|खत्म|नहीं/;
const NEW = /\bnew\b|\badd\b|another|కొత్త|చేర్చ|జోడ|नया|नई|नए|जोड/;
const GOAL = /\bgoal\b|\btarget\b|టార్గెట్|लक्ष्य/;
/** Words around a new bill that aren't its name. */
const AROUND = /^(new|add|another|a|an|the|my|i|have|of|for|is|bill|month|monthly|per|every|rupees?|also|started|కొత్త|కొత్తగా|చేర్చండి|చేర్చు|జోడించండి|నాకు|నా|నెలకు|నెల|ఒక|బిల్లు|రూపాయలు|రూపాయల|ఉంది|వచ్చింది|మొదలైంది|नया|नई|नए|जोड|जोडो|जोडें|एक|है|मेरा|मेरी|महीने|का|की|के|हर|बिल|रुपये|रुपए|शुरू|हुई|हुआ)$/;

/** The line someone is talking about, or null when it could be none or several. */
function lineIn(said: string, lines: PlanLine[]): PlanLine | null {
  // Its own name is the surest sign, such as "Car EMI" when there are two EMIs. The longest name wins.
  const named = lines
    .filter(({ name }) => plain(name).length > 2 && said.includes(plain(name)))
    .sort((a, b) => b.name.length - a.name.length);
  if (named.length > 0 && (named.length === 1 || named[0].name.length > named[1].name.length)) return named[0];
  if (named.length > 1) return null;
  for (const [belongs, ...words] of MEANINGS) {
    if (!words.some((each) => each.test(said))) continue;
    const meant = lines.filter(belongs);
    if (meant.length === 1) return meant[0];
    if (meant.length > 1) return null;
  }
  // One word of a longer name, such as "gym" for "Gym membership".
  const partly = lines.filter(({ name }) => plain(name).split(/\s+/).some((word) => word.length > 2 && said.split(/\s+/).includes(word)));
  return partly.length === 1 ? partly[0] : null;
}

/** The new amount for a line: "50,000", "went up by 2,000", or "from 45,000 to 50,000". Null when it isn't clear. */
export function newAmount(text: string, target: Target): number | null {
  if (saysMinus(text)) return null;
  const said = plain(text);
  const current = target.kind === "new" ? 0 : target.amount;
  const both = amountsIn(text)?.amounts;
  if (both?.length === 2) return both[0] === current ? both[1] : both[1] === current ? both[0] : null;
  const amount = target.kind === "habit" ? readSpending(text) : readAmount(text);
  // Zero said as a number. "No" and "none" are left for a yes or no.
  if (amount === "none" && both?.length === 1) return 0;
  if (typeof amount !== "number") return null;
  // "Add 2,000 to my rent"
  if (/\badd\b.*\bto\b/.test(said) && target.kind !== "new") return current + amount;
  if (target.kind !== "new" && more.MOVED.test(said)) return null;
  const [up, down] = [UP.test(said), DOWN.test(said)];
  const by = BY.test(said) || THE_RISE.test(said);
  if (target.kind === "new" || up === down || (TO.test(said) && !by)) return amount;
  // "Went up 5,000" is a rise of that much, however big. Only "to 50,000" is the new amount. A Yes always follows.
  if (up) return current + amount;
  return amount <= current ? current - amount : null;
}

export type Meant = { change: Change } | { needsAmount: Target } | null;

/** What someone wants changed. Null when it isn't clear, so Priya asks again. */
export function readChange(text: string, lines: PlanLine[], language: Language): Meant {
  const said = plain(text);
  const found = amountsIn(text);
  const hasAmount = (found?.amounts.length ?? 0) > 0;
  // A new goal needs a name and a cost, which Plan asks for. It must not change the goal already there.
  const isNew = NEW.test(said) || more.NEW.test(said);
  if (isNew && (GOAL.test(said) || more.MEANS.goal.test(said))) return null;
  const line = lineIn(said, lines);
  // "My new salary" is the salary there already. A new EMI or bill is one more.
  const onlyOne = line && (line.kind !== "bill" || line.id === "salary" || line.id === "rent");
  if (isNew && !onlyOne) {
    const target = { kind: "new" as const, name: newName(text) || translate(language, "priyaNewBill") };
    const to = hasAmount ? newAmount(text, target) : null;
    return to ? { change: { target, to } } : { needsAmount: target };
  }
  if (!line) return null;
  if (!hasAmount && STOP.test(said)) return canRemove(line) ? { change: { target: line, remove: true } } : { needsAmount: line };
  const to = newAmount(text, line);
  return to === null || !allowed(line, to) ? { needsAmount: line } : { change: { target: line, to } };
}

/** The name in "add a new Netflix bill, 650", or "" when there is none. */
function newName(text: string): string {
  const name = (amountsIn(text)?.rest ?? []).filter((word) => !AROUND.test(word)).slice(0, 3).join(" ");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** The reply to "What is the new amount?", or a correction. Someone may name a different line instead. */
export function readNew(text: string, target: Target, lines: PlanLine[], language: Language): Change | null {
  const read = readChange(text, lines, language);
  if (read && "change" in read) return read.change;
  const said = plain(text);
  const reply = text.replace(/^\s*(no|nope|వద్దు|కాదు|లేదు|నో|नहीं|नही)[\s,.।]+/i, "");
  if (target.kind === "new") {
    const to = newAmount(reply, target);
    const unnamed = target.name === translate(language, "priyaNewBill");
    return to ? { target: unnamed ? { ...target, name: newName(reply) || target.name } : target, to } : null;
  }
  const to = newAmount(reply, target);
  if (to !== null) return allowed(target, to) ? { target, to } : null;
  return (amountsIn(text)?.amounts.length ?? 0) === 0 && STOP.test(said) && !readsAsNo(said) && canRemove(target) ? { target, remove: true } : null;
}

const NO = /\bno\b|\bnope\b|\bnot\b|don.?t|that.?s all|nothing|వద్దు|ొద్దు|కాదు|లేదు|చాలు|అంతే|\bనో\b|नहीं|नही|मत |बस|(^|\s)ना($|\s)/;
const YES = /\byes\b|\byeah\b|\byep\b|\bok(ay)?\b|\bsure\b|correct|\bright\b|change it|అవును|సరే|ఓకే|కరెక్ట్|మార్చ|हाँ|हां|(^|\s)जी|ठीक|सही|ओके|बदल/;
const readsAsNo = (said: string) => NO.test(said) || more.NO.test(said);
/** Yes, no, or null when it isn't clear. Anything with a no in it is a no, so nothing is changed by mistake. */
export function readYes(text: string): boolean | null {
  const said = plain(text);
  if (readsAsNo(said)) return false;
  return YES.test(said) || more.YES.test(said) ? true : null;
}

/** Pay and the amounts every plan needs can be changed, not removed. */
export const canRemove = ({ kind, id }: PlanLine) => (kind === "bill" && id !== "salary") || kind === "goal";
/** A bill, pay or goal of nothing isn't one. */
export const allowed = (target: Target, to: number) => to >= 0 && (to > 0 || ["balance", "saving", "minimum", "habit"].includes(target.kind));

/** Change only this, and leave every other bill, goal and expense as it is. */
export function apply(draft: AppState, change: Change) {
  const { core } = draft;
  const { target } = change;
  if (target.kind === "new") {
    if (!("to" in change)) return;
    const payday = core.recurring.find(({ id }) => id === "salary")?.day ?? 1;
    // Two days after payday, as for a bill typed without a day.
    core.recurring.push({ id: newId(), name: target.name, direction: "out", amount: change.to, day: afterPayday(payday, 2), flexibility: "fixed" });
    return;
  }
  // A cut was worked out from the old amount, so it no longer holds.
  if (target.kind === "bill" || target.kind === "habit") draft.kept = draft.kept.filter(({ itemId }) => itemId !== target.id);
  if ("remove" in change) {
    if (target.kind === "goal") core.goals = core.goals.filter(({ id }) => id !== target.id);
    else core.recurring = core.recurring.filter(({ id }) => id !== target.id);
    return;
  }
  const { to } = change;
  switch (target.kind) {
    case "payout":
      core.dated = core.dated?.map((item) => (item.direction === "in" && item.date > core.today ? { ...item, amount: to } : item));
      return;
    case "payment":
      core.dated = core.dated?.map((item) => (item.id === target.id ? { ...item, amount: to } : item));
      return;
    case "balance":
      return setBalance(draft, to);
    case "saving":
      core.monthlySaving = to;
      return;
    case "minimum":
      core.minimumBalance = to;
      return;
    case "goal":
      core.goals = core.goals.map((goal) => (goal.id === target.id ? { ...goal, target: to } : goal));
      return;
    case "habit":
      core.habits = core.habits.map((habit) => {
        if (habit.id !== target.id) return habit;
        const perDay = Number((to / DAYS_PER_MONTH).toFixed(2));
        const low = habit.minPerDay !== undefined && habit.minPerDay < perDay;
        return low || habit.flexibility !== "reducible" ? { ...habit, perDay } : { ...habit, perDay, minPerDay: Math.floor(perDay / 2) };
      });
      return;
    case "bill":
      core.recurring = core.recurring.map((bill) => {
        if (bill.id !== target.id) return bill;
        const { minAmount, ...rest } = bill;
        if (minAmount === undefined || minAmount < to) return { ...bill, amount: to };
        return { ...rest, amount: to, flexibility: "fixed" };
      });
  }
}

/** When the monthly saving is no longer safe, the amount to bring it down to. */
export function saferSaving(app: AppState): { now: number; to: number } | null {
  const state = moneyState(app);
  const most = mostSaving(state);
  if (state.monthlySaving <= most) return null;
  return { now: app.core.monthlySaving, to: Math.max(0, app.core.monthlySaving - (state.monthlySaving - most)) };
}
