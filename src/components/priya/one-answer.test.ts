import { describe, expect, it } from "vitest";
import { byTopic, correctedTo, namesAnother } from "./one-answer";
import { answersFrom, picked } from "./told";

describe("an amount that was taken back", () => {
  it.each([
    ["By mistake I said 300, sorry, by mistake I said 200, it is 2000", "2000"], ["By mistake I said 300, by mistake I said 200, 2000", "2000"],
    ["I said 200 by mistake, it's 2000", "2000"], ["200 no 2000", "2000"], ["300 sorry 200", "200"], ["200, no, no, 2000", "2000"], ["50 a day, sorry, 60 a day", "60 a day"],
    ["పొరపాటున 200 అన్నాను, 2000", "2000"], ["200 కాదు 2000", "2000"], ["गलती से 200 बोला, 2000", "2000"], ["सॉरी 200 नहीं, 2000", "2000"],
  ])("%s", (said, last) => expect(correctedTo(said)).toBe(last));
  it.each(["2000", "sorry, 2000", "350 and 500", "1500 for electricity and 500 for internet", "no EMIs", "కరెంటు 1500, ఇంటర్నెట్ 500"])("%s has none", (said) =>
    expect(correctedTo(said)).toBeUndefined());
  it("isn't added up when everything is said at once either", () => {
    const said = "My salary is 45,000. Electricity is 200. Sorry, by mistake, electricity is 2,000.";
    expect(answersFrom(picked.parse({ pay: 45_000, power: [200, 2_000], emis: [], otherSpending: [] }), said)).toEqual({ pay: 45_000 });
  });
});

describe("one answer to two questions", () => {
  it.each([
    ["transport", "3000 for traveling charges and 1000 rupees for other shopping charges", { transport: "3000 for traveling charges", otherSpending: "1000 rupees for other shopping charges" }],
    ["transport", "3000, and for shopping, 1000", { transport: "3000", otherSpending: "1000" }],
    ["pay", "Monthly salary 2 lakhs, bank balance 3 lakhs.", { pay: "Monthly salary 2 lakhs", balance: "bank balance 3 lakhs" }],
    ["pay", "My monthly salary is 2 lakhs and my bank balance is 3 lakhs.", { pay: "My monthly salary is 2 lakhs", balance: "my bank balance is 3 lakhs" }],
    ["pay", "నా నెల జీతం 2,00,000, బ్యాంక్ బ్యాలెన్స్ 3,00,000.", { pay: "నా నెల జీతం 2,00,000", balance: "బ్యాంక్ బ్యాలెన్స్ 3,00,000" }],
    ["pay", "मेरी सैलरी 2,00,000 है और बैंक बैलेंस 3,00,000 है।", { pay: "मेरी सैलरी 2,00,000 है", balance: "बैंक बैलेंस 3,00,000 है" }],
    ["pay", "bank balance 3 lakhs", { balance: "bank balance 3 lakhs" }],
    ["balance", "minimum balance 5000", { minimum: "minimum balance 5000" }],
    ["rent", "rent is 8000, groceries 3000", { rent: "rent is 8000", groceries: "groceries 3000" }],
    ["transport", "ప్రయాణానికి 3000, షాపింగ్‌కి 1000", { transport: "ప్రయాణానికి 3000", otherSpending: "షాపింగ్‌కి 1000" }],
    ["transport", "पेट्रोल 3000 और शॉपिंग 1000", { transport: "पेट्रोल 3000", otherSpending: "शॉपिंग 1000" }],
  ] as const)("%s: %s", (asked, said, each) => {
    const found = byTopic(asked, said);
    expect(Object.fromEntries(Object.entries(found ?? {}).map(([step, words]) => [step, words.trim()]))).toEqual(each);
  });
  it.each([
    ["power", "1500 for electricity and 500 for internet"], ["otherSpending", "350 for recharge and 500 for shopping"], ["transport", "petrol 2000 and bus 500"],
    ["transport", "3000"], ["power", "2000 with the internet bill"], ["emi", "bike 4200 and phone 1500"], ["emi", "auto loan 3000 and shopping card 500"],
    ["otherSpending", "bus pass 500"], ["pay", "2 lakhs"], ["pay", "salary comes to my bank, 2 lakhs"], ["balance", "20,000 in the bank after my salary"],
  ] as const)("%s: %s is only about that", (asked, said) => expect(byTopic(asked, said)).toBeUndefined());
  it("asks again when it can't tell which is which", () => {
    expect(byTopic("transport", "ప్రయాణానికి 3000 షాపింగ్‌కి 1000")).toBeNull();
    expect(byTopic("pay", "monthly salary 2 lakhs bank balance 3 lakhs")).toBeNull();
    expect(namesAnother("pay", "2 lakhs. Sorry, bank balance 3 lakhs")).toBe(true);
  });
  it("doesn't trust Dictate over the words beside an amount", () => {
    const none = { power: [], emis: [], otherSpending: [] };
    const said = "Monthly salary 2 lakhs, bank balance 3 lakhs.";
    expect(answersFrom(picked.parse({ ...none, pay: 3_00_000, balance: 3_00_000 }), said)).toEqual({ balance: 3_00_000 });
    expect(answersFrom(picked.parse({ ...none, pay: 2_00_000, balance: 3_00_000 }), said)).toEqual({ pay: 2_00_000, balance: 3_00_000 });
  });
});
