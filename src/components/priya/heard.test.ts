import { describe, expect, it } from "vitest";
import { readAmount, readDay, readGoal, readSpending, readTotal } from "./heard";

describe("spoken amounts", () => {
  it.each([
    ["₹45,000", 45_000], ["45000 rupees", 45_000], ["45 thousand", 45_000], ["45k", 45_000], ["Rs. 1,50,000", 1_50_000], ["1.5 lakh", 1_50_000],
    ["Forty five thousand.", 45_000], ["forty-five thousand", 45_000], ["one lakh twenty thousand", 1_20_000], ["a lakh", 1_00_000],
    ["two hundred and fifty", 250], ["It's around three hundred a day", 300], ["twelve thousand five hundred", 12_500], ["two crore", 2_00_00_000],
  ])("English: %s", (said, amount) => expect(readAmount(said)).toBe(amount));

  it.each([
    ["నలభై ఐదు వేలు", 45_000], ["నలభై ఐదు వేల రూపాయలు", 45_000], ["45 వేలు", 45_000], ["నా జీతం ₹45,000.", 45_000], ["ఒక లక్ష", 1_00_000],
    ["లక్ష రూపాయలు", 1_00_000], ["లక్షన్నర", 1_50_000], ["రెండున్నర లక్షలు", 2_50_000], ["ఒకటిన్నర లక్ష", 1_50_000], ["అర లక్ష", 50_000], ["డెబ్బై ఐదు వేలు", 75_000],
    ["పన్నెండు వేల ఐదు వందలు", 12_500], ["ఒక మూడు వందలు", 300], ["వెయ్యి", 1_000], ["ఐదు వందల యాభై", 550], ["లక్షా ఇరవై వేలు", 1_20_000], ["౪౫౦౦౦", 45_000],
  ])("Telugu: %s", (said, amount) => expect(readAmount(said)).toBe(amount));

  it.each([
    ["डेढ़ लाख", 1_50_000], ["ढाई हज़ार", 2_500], ["साढ़े पाँच हज़ार", 5_500], ["पैंतालीस हज़ार रुपये", 45_000], ["सवा लाख", 1_25_000], ["पौने दो लाख", 1_75_000], ["साढ़े सात सौ", 750], ["एक लाख पच्चीस हज़ार पाँच सौ", 1_25_500],
    ["एक लाख", 1_00_000], ["बारह हज़ार पाँच सौ", 12_500], ["मेरी सैलरी 45 हज़ार है", 45_000], ["करीब तीन सौ", 300], ["४५,०००", 45_000], ["निन्यानवे हज़ार", 99_000],
  ])("Hindi: %s", (said, amount) => expect(readAmount(said)).toBe(amount));

  it.each(["No", "No, none.", "nothing", "I don't have any", "లేవు", "ఏమీ లేదు", "EMIలు లేవు.", "नहीं", "कोई EMI नहीं है", "0", "సున్నా", "ज़ीरो"])(
    "none: %s", (said) => expect(readAmount(said)).toBe("none"));

  it.each(["", "hello", "అవును", "20 30", "45,000 or 50,000", "no, 3000", "five thousand two lakh", "साढ़े", "ten twenty thousand", "లక్షకి ఇరవై వేలు", "వెయ్యిన్నర", "9999999999999"])(
    "asks again instead of guessing: %s", (said) => expect(readAmount(said)).toBeNull());
});

describe("everyday spending", () => {
  it.each([
    ["4000", 4_000], ["four thousand a month", 4_000], ["50 a day", 1_521], ["500 every week", 2_167], ["నెలకు నాలుగు వేలు", 4_000], ["రోజుకు 50", 1_521], ["వారానికి 500", 2_167],
    ["महीने के 4 हज़ार", 4_000], ["रोज़ 50 रुपये", 1_521], ["हफ़्ते के 500", 2_167], ["లేదు", "none"], ["మరి", null],
  ])("%s", (said, month) => expect(readSpending(said)).toBe(month));
});

describe("several amounts in one answer", () => {
  it.each([
    ["It will cost 350 for recharge and 500 for shopping", 850], ["recharge 350, Netflix 200, shopping 1,000", 1_550], ["350 and 500", 850], ["350, 500", 850], ["350 500", 850],
    ["three hundred fifty for recharge and five hundred for shopping", 850], ["350 and 500, so 850 in total", 850], ["350 for recharge and nothing else", 350],
    ["recharge 350, shopping 500, nothing else", 850], ["రీచార్జ్ 350, షాపింగ్ 500", 850], ["రీచార్జ్‌కి మూడు వందల యాభై, షాపింగ్‌కి ఐదు వందలు", 850],
    ["रिचार्ज 350 और शॉपिंग 500", 850], ["रिचार्ज के साढ़े तीन सौ और शॉपिंग के पाँच सौ", 850], ["350 for recharge and 50 a day for tea", 1_871], ["350", 350], ["nothing", "none"],
  ])("%s", (said, total) => expect(readTotal(said, { everyday: true })).toBe(total));
  it.each(["350 or 500", "350 to 500", "200-300", "350, no, 500", "350, sorry, 500", "350, no no, 500", "2 recharges of 350", "300 each for two phones, and 500", "350 for 28 days and 500", "350 లేదా 500", "350 కాదు 500", "350 या 500", "hello"])(
    "asks again: %s", (said) => expect(readTotal(said, { everyday: true })).toBeNull());
  it("adds up bills, but not a salary", () => {
    expect(readTotal("Electricity 1,200 and internet 600")).toBe(1_800);
    expect(readAmount("Electricity 1,200 and internet 600")).toBeNull();
  });
});

describe("payday", () => {
  it.each([
    ["1", 1], ["On the first", 1], ["1st", 1], ["the 25th", 25], ["twenty fifth", 25], ["1 January 2027", 1], ["last day of the month", 31],
    ["ఒకటో తేదీ", 1], ["1వ తేదీన", 1], ["ఒకటి", 1], ["ఐదో తేదీ", 5], ["ఇరవై ఐదో తేదీ", 25], ["నెలాఖరున", 31],
    ["एक तारीख", 1], ["पहली तारीख को", 1], ["पाँच तारीख", 5], ["महीने की 7 तारीख", 7], ["तीस", 30],
  ])("%s", (said, day) => expect(readDay(said)).toBe(day));
  it.each(["", "soon", "45", "1 or 5", "लाख", "0"])("asks again: %s", (said) => expect(readDay(said)).toBeNull());
});

describe("goal", () => {
  it.each([
    ["A bike. One lakh rupees.", "bike", 1_00_000], ["I want to buy a new laptop for 60,000", "laptop", 60_000],
    ["బైక్. ఒక లక్ష రూపాయలు.", "బైక్", 1_00_000], ["నాకు బైక్ కావాలి, లక్ష రూపాయలు", "బైక్", 1_00_000],
    ["बाइक, एक लाख रुपये", "बाइक", 1_00_000], ["मुझे लैपटॉप के लिए साठ हज़ार चाहिए", "लैपटॉप", 60_000],
  ])("%s", (said, name, cost) => expect(readGoal(said)).toEqual({ name, cost }));
  it("leaves a long sentence without a name, and knows when there is no goal", () => {
    expect(readGoal("my younger sister wedding next summer 2 lakh")).toEqual({ name: "", cost: 2_00_000 });
    expect(readGoal("ఏమీ లేదు")).toBe("none");
    expect(readGoal("a bike")).toBeNull();
  });
});
