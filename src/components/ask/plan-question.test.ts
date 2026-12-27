import { describe, expect, it, vi } from "vitest";
import { runTool } from "@/agent/tools";
import { sampleQuestions, type Language } from "@/i18n";
import { financeAnswer } from "@/i18n/financeAnswers";
import { LANGUAGES } from "@/i18n/languages";
import { comparePurchase } from "@/lib/money/purchase";
import type { ShownRole } from "@/lib/money/roles";
import { sampleStateForRole } from "@/lib/money/samples";
import type { MoneyState } from "@/lib/money/types";
import type { Turn } from "../app/store";
import { answerInWords } from "./plan-question";
import type { Understood } from "./understand";

vi.mock("server-only", () => ({}));

const shop = sampleStateForRole("business");
const ask = (role: ShownRole, language: Language, question: string, turns: Turn[] = [], state: MoneyState = sampleStateForRole(role)) =>
  answerInWords(question, { state, language, turns, mentioned: [] });
const after = (result: Understood): Turn[] => [{ id: "before", question: "Before", mentions: [], state: sampleStateForRole("me"), result }];

const friday = "2027-01-08";
const buyerPays = (date: string) => ({ date: friday, changes: [{ id: "order-204", date, released: true }] });
/** The assistant's fixed sentence for the same tool call. */
async function fromTool(role: ShownRole, language: Language, tool: "check_dispatch" | "check_slow_week", args: object) {
  const result = await runTool(sampleStateForRole(role), tool, args);
  if (result.status !== "ok") throw new Error(result.message);
  return financeAnswer(tool, result.facts, language);
}

describe("the shop's questions without AI", () => {
  it.each([
    ["en", "Can I pay everyone Friday?"], ["en", "Will I have enough money to pay all my staff on Friday?"],
    ["en", "Can I pay everyone on 8 January?"], ["en", "Does payroll clear?"],
    ["hi", "क्या शुक्रवार को सबको पैसे दे पाऊँगा?"], ["hi", "शुक्रवार को सबको सैलरी दे पाऊंगी क्या?"],
    ["te", "శుక్రవారం అందరికీ డబ్బు ఇవ్వగలనా?"], ["te", "శుక్రవారం అందరికీ జీతం ఇవ్వొచ్చా?"],
  ] as const)("%s: %s leaves ₹10,000, which is ₹15,000 short", async (language, question) => {
    const { result, reply } = ask("business", language, question);
    expect(result).toEqual({ tool: "message", picture: { kind: "dispatch", request: { date: friday } } });
    expect(reply).toEqual({ text: await fromTool("business", language, "check_dispatch", { date: friday }), language });
    for (const figure of ["8", "2027", "₹10,000", "₹15,000"]) expect(reply!.text).toContain(figure);
  });

  it.each([
    ["en", "Does payroll clear if the buyer pays Monday?"], ["en", "If the buyer pays Monday, can I pay everyone Friday?"],
    ["en", "What if the customer’s payment is on 11 January?"], ["en", "Can I pay everyone Friday if the buyer pays Monday?"],
    ["hi", "ग्राहक सोमवार को पैसे दे, तो क्या सैलरी निकल जाएगी?"], ["hi", "अगर खरीदार सोमवार को पैसे दे तो क्या शुक्रवार को सबको दे पाऊँगा?"],
    ["te", "కస్టమర్ సోమవారం కడితే, జీతాలు ఇవ్వగలనా?"], ["te", "సోమవారం కస్టమర్ డబ్బు ఇస్తే శుక్రవారం అందరికీ ఇవ్వగలనా?"],
  ] as const)("%s: %s changes nothing for Friday", async (language, question) => {
    const { result, reply } = ask("business", language, question);
    expect(result).toEqual({ tool: "message", dispatch: buyerPays("2027-01-11"), picture: { kind: "dispatch", request: buyerPays("2027-01-11") } });
    expect(reply!.text).toBe(await fromTool("business", language, "check_dispatch", buyerPays("2027-01-11")));
    for (const figure of ["₹10,000", "₹15,000", "₹1,30,000"]) expect(reply!.text).toContain(figure);
  });

  it.each([
    ["en", "What if the buyer pays Thursday?"], ["en", "What happens if the customer pays on Thursday?"],
    ["hi", "ग्राहक गुरुवार को पैसे दे तो?"], ["hi", "अगर ख़रीदार 7 जनवरी को पैसे दे तो?"],
    ["te", "కస్టమర్ గురువారం కడితే?"], ["te", "కొనుగోలుదారు జనవరి 7న డబ్బు ఇస్తే?"],
  ] as const)("%s: %s leaves ₹1,30,000", async (language, question) => {
    const { result, reply } = ask("business", language, question);
    expect(result).toEqual({ tool: "message", dispatch: buyerPays("2027-01-07"), picture: { kind: "dispatch", request: buyerPays("2027-01-07") } });
    expect(reply!.text).toBe(await fromTool("business", language, "check_dispatch", buyerPays("2027-01-07")));
    expect(reply!.text).toContain("₹1,30,000");
    expect(reply!.text).not.toContain("₹15,000");
  });

  it.each([
    ["en", "What can I pay the supplier now?"], ["en", "How much can I pay the supplier?"],
    ["hi", "अभी सप्लायर को कितना दे सकता हूँ?"], ["te", "ఇప్పుడు సప్లయర్‌కి ఎంత కట్టగలను?"], ["te", "సప్లయర్ కి ఎంత ఇవ్వొచ్చు?"],
  ] as const)("%s: %s is at most ₹25,000, and says nothing about payroll's own limit", (language, question) => {
    const { reply } = ask("business", language, question);
    expect(reply!.text).toContain("₹25,000");
    expect(reply!.text).not.toContain("₹70,000");
  });
});

describe("what payments are coming up, without AI", () => {
  it.each([
    ["en", "What payments are coming up?"], ["en", "Which payments do I have coming up?"], ["en", "What are my next payments?"],
    ["hi", "आगे कौन-कौन से पेमेंट हैं?"], ["hi", "आने वाले पेमेंट कौन से हैं?"],
    ["te", "త్వరలో ఏ పేమెంట్లు ఉన్నాయి?"], ["te", "రాబోయే పేమెంట్లు ఏవి?"],
  ] as const)("%s: %s lists all three in date order", (language, question) => {
    const { result, reply } = ask("business", language, question);
    expect(result).toEqual({ tool: "message" });
    const at = ["Supplier advance", "₹40,000", "Payroll", "₹85,000", "Order 204", "₹1,20,000"].map((part) => reply!.text.indexOf(part));
    expect(at).not.toContain(-1);
    expect(["Supplier advance", "Payroll", "Order 204"].map((name) => reply!.text.indexOf(name))).toEqual([at[0], at[2], at[4]].toSorted((a, b) => a - b));
  });

  it("says which come in and which is on hold", () => {
    const text = (state: MoneyState) => ask("business", "en", "What payments are coming up?", [], state).reply?.text;
    expect(text(shop)).toBe("Supplier advance: ₹40,000 goes out on 7 January 2027. Payroll: ₹85,000 goes out on 8 January 2027. Order 204: ₹1,20,000 is due to come in on 11 January 2027, but it’s still on hold.");
    expect(text({ ...shop, dated: shop.dated!.map((item) => ({ ...item, held: false })) })).toContain("Order 204: ₹1,20,000 comes in on 11 January 2027.");
    expect(text({ ...shop, dated: [] })).toBeUndefined();
  });

  it("counts monthly bills, skips what is past or ended, and stops at four", () => {
    const bill = { direction: "out" as const, amount: 9_000, day: 5, flexibility: "fixed" as const };
    const state: MoneyState = {
      ...shop,
      dated: [...shop.dated!, { id: "old", name: "Old order", direction: "in", amount: 1, date: shop.today }],
      recurring: [{ ...bill, id: "rent", name: "Shop rent" }, { ...bill, id: "loan", name: "Loan", endsOn: shop.today }],
    };
    const { text } = ask("business", "en", "What payments are coming up?", [], state).reply!;
    expect(text.match(/^[^:]+|(?<=\d{4}\. )[^:]+/g)).toEqual(["Shop rent", "Supplier advance", "Payroll", "Order 204"]);
  });

  it("has a sentence of each kind in every language", () => {
    for (const language of LANGUAGES) {
      const { text } = ask("business", language, "What payments are coming up?", [], { ...shop, dated: [...shop.dated!, { ...shop.dated![2], id: "order-205", name: "Order 205", held: false }] }).reply!;
      for (const part of ["₹40,000", "₹85,000", "Order 204: ", "Order 205: "]) expect(text).toContain(part);
      expect(text).not.toMatch(/undefined|[{}?]|\uFFFD/);
    }
  });

  it.each([
    "What payments are coming up Friday?", "What payments are not coming up?", "What payments are coming up next week?", "What is the balance for my next payment?",
    "What happens to my next payment?", "What is my biggest upcoming payment?", "Can I pay my next payment?", "When is my next payment?",
    "आगे सबसे ज़्यादा पेमेंट कौन सा है?", "आगे कौन से पेमेंट नहीं हैं?", "త్వరలో ఏ పేమెంట్లు లేవు?",
  ])("isn't answered for: %s", (question) => expect(ask("business", "en", question).reply).toBeUndefined());
});

describe("the rider's slow week without AI", () => {
  it.each([
    ["en", "What if this week is slow?"], ["en", "What if I have a slow week?"], ["en", "What happens if work is slow this week?"],
    ["hi", "इस हफ़्ते कम काम मिला तो?"], ["hi", "अगर यह हफ़्ता धीमा रहा तो?"],
    ["te", "ఈ వారం పని తగ్గితే?"], ["te", "ఈ వారం ఆర్డర్లు తక్కువ వస్తే?"],
  ] as const)("%s: %s drops below on 10 January and reaches -₹420 on 11 January", async (language, question) => {
    const { result, reply } = ask("delivery", language, question);
    expect(result).toEqual({ tool: "message", picture: { kind: "slowWeek" } });
    expect(reply!.text).toBe(await fromTool("delivery", language, "check_slow_week", {}));
    for (const figure of ["₹5,200", "₹3,700", "₹0", "10", "-₹420", "11", "₹1,420"]) expect(reply!.text).toContain(figure);
  });

  it("has a sentence in every language, also for a week that stays safe", async () => {
    const rich = { ...sampleStateForRole("delivery"), balance: 50_000 };
    const safe = await runTool(rich, "check_slow_week", {});
    if (safe.status !== "ok") throw new Error(safe.message);
    for (const language of LANGUAGES) {
      expect(await fromTool("delivery", language, "check_slow_week", {})).not.toMatch(/undefined|[{}?]|\uFFFD/);
      const answer = financeAnswer("check_slow_week", safe.facts, language);
      expect(answer).toContain("₹3,700");
      expect(answer).not.toMatch(/undefined|[{}?]|\uFFFD|₹1,420/);
    }
    expect(financeAnswer("check_slow_week", safe.facts, "en"))
      .toBe("If this week is slow, on 28 December 2026 you’d get ₹3,700 instead of ₹5,200. You’d still keep your minimum balance through 22 January 2027.");
  });
});

describe("buying something on a named day without AI", () => {
  it.each([
    ["en", "What if I buy a ₹40,000 phone on 3 February?"], ["en", "Can I buy a 40k phone on February 3rd, 2027?"],
    ["en", "Can I buy a phone for Rs. 40,000 on 3 Feb?"],
    ["hi", "3 फ़रवरी को ₹40,000 का फ़ोन खरीदूँ तो?"], ["hi", "क्या मैं फरवरी 3 को 40 हज़ार का फ़ोन ख़रीद सकता हूँ?"],
    ["te", "3 ఫిబ్రవరి రోజు ₹40,000 ఫోన్ కొనొచ్చా?"], ["te", "ఫిబ్రవరి 3న ₹40,000 ఫోన్ కొంటే?"],
  ] as const)("%s: %s keeps the day", (language, question) => {
    expect(ask("me", language, question).result).toMatchObject({ tool: "purchase", inputs: { price: 40_000, payOn: "2027-02-03" } });
  });

  it("is safe on 3 February but moves both goals by 61 days, and 2 October moves none", () => {
    const { result } = ask("me", "en", "What if I buy a ₹40,000 phone on 3 February?");
    if (result.tool !== "purchase") throw new Error(result.tool);
    const options = comparePurchase(sampleStateForRole("me"), result.inputs);
    const on = (date: string) => options.find(({ payments }) => payments[0].date === date);
    expect(on("2027-02-03")).toMatchObject({ kind: "onDate", safe: true, goalDelays: [{ days: 61 }, { days: 61 }] });
    expect(on("2027-10-02")).toMatchObject({ safe: true, goalDelays: [{ days: 0 }, { days: 0 }] });
  });

  it("never takes the day or the year for a price, and keeps the day while asking for the price", () => {
    const asked = ask("me", "en", "Can I buy a phone on 15 February 2027?").result;
    expect(asked).toMatchObject({ tool: "clarify", about: { missing: "price", payOn: "2027-02-15" } });
    expect(ask("me", "en", "40,000", after(asked)).result).toMatchObject({ tool: "purchase", inputs: { price: 40_000, payOn: "2027-02-15" } });
    expect(ask("me", "en", "Can I buy a ₹500 shirt on 3 March 2027?").result).toMatchObject({ inputs: { price: 500, payOn: "2027-03-03" } });
  });

  it("keeps the day when only the price changes", () => {
    const asked = ask("me", "en", "What if I buy a ₹40,000 phone on 3 February?").result;
    expect(ask("me", "en", "What if it costs 30,000?", after(asked)).result).toMatchObject({ inputs: { price: 30_000, payOn: "2027-02-03" } });
  });

  it.each([
    "Can I buy a ₹40,000 phone on Friday?", "Can I buy a ₹40,000 phone on 30 February?", "Can I buy a ₹40,000 phone on 3 February 2029?",
    "Can I buy a ₹40,000 phone on the 3rd?", "Can I buy a ₹40,000 phone on 3/2/2027?", "Can I buy a ₹40,000 phone in February?",
    "Can I buy a ₹40,000 phone before 3 February?", "Can I buy a ₹40,000 phone on 3 February or 5 March?",
    "Can I buy a ₹40,000 phone? My rent is due on 3 February",
    "3 फ़रवरी से पहले ₹40,000 का फ़ोन खरीदूँ तो?", "ఫిబ్రవరి 3 తర్వాత ₹40,000 ఫోన్ కొంటే?",
  ])("doesn't guess the day in: %s", (question) => expect(ask("me", "en", question).result).toEqual({ tool: "unknown" }));

  it.each(["Can I buy a ₹40,000 phone?", "May I buy a ₹40,000 phone?", "పాత ఫోన్ మార్చి ₹40,000 ఫోన్ కొనొచ్చా?"])("reads no day in: %s", (question) => {
    expect(ask("me", "en", question).result).toEqual({ tool: "purchase", inputs: { price: 40_000 }, wantsEmi: false });
  });
});

describe("near misses", () => {
  it.each([
    "Can I pay everyone Friday?", "క్రిందటి శుక్రవారం అందరికీ డబ్బు ఇవ్వగలనా?", "शुक्रवार को सबको पैसे दे पाऊँगा?",
    "What if the buyer pays Thursday?", "What can I pay the supplier now?", "What if this week is slow?",
  ])("someone with a salary asking “%s” gets no made-up answer", (question) => {
    expect(ask("me", "en", question)).toEqual({ result: { tool: "unknown" } });
  });

  it.each([
    "Can I pay everyone Monday?", "Can I pay everyone Thursday?", "Can I pay everyone next Friday?", "Can I pay everyone?",
    "Can I pay everyone Friday if I skip the supplier?", "Can I pay everyone Friday without a loan?", "Why can’t I pay everyone Friday?",
    "Can everyone pay me Friday?", "Did I pay everyone Friday?",
    "What if the buyer doesn’t pay Thursday?", "What if the buyer pays half on Thursday?", "What if the buyer pays after Thursday?",
    "What if the buyer pays?", "What if I pay the buyer Thursday?", "Will the buyer pay Thursday?", "Does payroll clear Monday if the buyer pays Friday?",
    "When can I pay the supplier?", "What can the supplier pay now?", "What can I pay the supplier Monday?",
    "ग्राहक गुरुवार को पैसे न दे तो?", "ग्राहक को गुरुवार को पैसे दे तो?", "तो क्या ग्राहक गुरुवार को पैसे देगा?", "सप्लायर अभी कितना दे सकता है?",
    "కస్టమర్ గురువారం కట్టకపోతే?", "కస్టమర్‌కి గురువారం కడితే?", "శుక్రవారం అందరికీ డబ్బు ఇవ్వలేనా?",
  ])("the shop's “%s” isn't answered as something it only looks like", (question) => {
    expect(ask("business", "en", question).reply).toBeUndefined();
  });

  it.each(["Is this week slow?", "What if next week is slow?", "What if this week isn’t slow?", "What if I spend less this week?", "ఈ వారం ఖర్చు తగ్గితే?", "Can I pay everyone Friday?"])(
    "the rider's “%s” isn't answered as a slow week", (question) => expect(ask("delivery", "en", question).reply).toBeUndefined());

  it("needs one supplier, one buyer and a payroll in the plan", () => {
    const without = (...ids: string[]) => ({ ...shop, dated: shop.dated!.filter(({ id }) => !ids.includes(id)) });
    const twice = (id: string) => ({ ...shop, dated: [...shop.dated!, { ...shop.dated!.find((item) => item.id === id)!, id: `${id}-2` }] });
    const answer = (question: string, state: MoneyState) => ask("business", "en", question, [], state).reply;
    expect(answer("What can I pay the supplier now?", twice("advance"))).toBeUndefined();
    expect(answer("What can I pay the supplier now?", without("advance"))).toBeUndefined();
    expect(answer("What if the buyer pays Thursday?", twice("order-204"))).toBeUndefined();
    expect(answer("Can I pay everyone Friday?", without("payroll"))).toBeUndefined();
    expect(answer("Can I pay everyone Friday?", { ...shop, dated: undefined })).toBeUndefined();
  });

  it("leaves a question with something attached to the card for that thing", () => {
    const mentioned = [{ id: "rent", type: "bill" as const }];
    expect(answerInWords("What if this week is slow?", { state: sampleStateForRole("delivery"), language: "en", turns: [], mentioned }))
      .toEqual({ result: { tool: "bill", itemId: "rent" } });
  });
});

/** What each suggested question gets with AI off, in the order they are shown. */
const expected = {
  me: ["purchase", "break", "savings", "forecast", "expense", "document"],
  delivery: ["-₹420", "purchase", "forecast", "₹1,080", "forecast", "expense"],
  business: ["₹10,000", "₹1,30,000", "₹25,000", "₹1,30,000", "₹1,20,000", "₹85,000"],
} satisfies Record<ShownRole, string[]>;

describe.each(["en", "hi", "te"] as const)("suggested questions without AI in %s", (language) => {
  it.each(Object.entries(expected) as [ShownRole, string[]][])("%s", (role, answers) => {
    const given = sampleQuestions(role, language).map((question, i) => {
      const { result, reply } = ask(role, language, question);
      if (reply) return reply.text.includes(answers[i]) ? answers[i] : reply.text;
      return result.tool === "unknown" ? "none" : result.tool;
    });
    expect(given).toEqual(answers);
  });
});
