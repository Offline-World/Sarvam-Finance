import { describe, expect, it } from "vitest";
import { formatDate, loadText, translate, type TextKey, type Values } from "@/i18n";
import { LANGUAGES, type Language } from "@/i18n/languages";
import { PURPOSES } from "@/lib/money/purchase";
import { sampleStateForRole } from "@/lib/money/samples";
import { toCard, type CardEvent } from "./live";
import { ifTitle, optionName, purchaseCards, purchaseVerdict } from "./options";
import { purposeOf } from "./understand";

const state = sampleStateForRole("me");
const view = (language: Language) => ({
  t: (key: TextKey, values?: Values) => translate(language, key, values),
  date: (on: string | null) => (on ? formatDate(on, language) : ""), longDate: (on: string) => formatDate(on, language),
});

describe("what the money is for", () => {
  it.each([
    ["Can I go on a Bombay trip with 20,000?", "go"], ["can i go to goa for 15000", "go"], ["బాంబే ట్రిప్‌కి 20,000తో వెళ్లొచ్చా?", "go"], ["20,000 में गोवा घूमने जा सकता हूँ?", "go"],
    ["Can I give my sister 30,000 for her wedding?", "give"], ["Can I pay 25,000 for a course?", "pay"],
    ["Can I buy a 40,000 phone?", undefined], ["Can I buy a gift for 5,000?", undefined], ["ఫోన్ కొనొచ్చా?", undefined], ["क्या मैं फ़ोन खरीद सकता हूँ?", undefined],
  ])("%s", (question, purpose) => expect(purposeOf(question)).toBe(purpose));
  it("comes from the question when the AI leaves it out, and from the AI when it doesn't", () => {
    const card = (inputs: object, question: string) => toCard({ type: "card", tool: "check_purchase", inputs, facts: {}, sample: true, referenceDate: "2026-12-26" } as CardEvent, question);
    expect(card({ price: 1 }, "A trip to Goa?")).toMatchObject({ inputs: { purpose: "go" } });
    expect(card({ price: 1, purpose: "give" }, "A trip to Goa?")).toMatchObject({ inputs: { purpose: "give" } });
  });
});

describe("the words for it", () => {
  const all = (language: Language, purpose?: (typeof PURPOSES)[number]) => {
    const cards = purchaseCards(state, { price: 20_000, purpose, payOn: "2027-02-01", emi: { months: 12, perMonth: 1_900, payToday: 0 } });
    const shown = view(language);
    return [purchaseVerdict(state, cards, shown)[0], ...cards.flatMap((card) => [ifTitle(card, state, shown), optionName(card, state, shown)])].join(" | ");
  };
  it("tells someone to go on a trip, and still to buy a phone", () => {
    expect(all("en", "go")).toMatch(/^Not today\. Go on 2 \w+ 2027\./);
    expect(all("en", "go")).toContain("If you go on 1 February 2027");
    expect(all("en", "give")).toContain("Give it on");
    expect(all("en", "buy")).toBe(all("en"));
    expect(all("en")).toContain("Buy it on");
  });
  it.each(LANGUAGES)("never says buy for a trip, a gift or a fee in %s", async (language) => {
    await loadText(language);
    const buy = /\bbuy\b|కొన|కొంట|కొని|खरीद|வாங்|ಖರೀದಿ|വാങ്ങ|घ्या\b|घेत|কিন|ખરીદ|ਖਰੀਦ|କିଣ/i;
    for (const purpose of ["go", "give", "pay"] as const) expect(all(language, purpose)).not.toMatch(buy);
    expect(all(language)).not.toBe(all(language, "go"));
  });
});
