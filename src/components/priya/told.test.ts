import { describe, expect, it } from "vitest";
import { daysIn, saysNone } from "./heard";
import { answersFrom, picked, RULES, type Picked } from "./told";

const nothing = picked.parse({});
const read = (said: string, found: Partial<Picked>) => answersFrom({ ...nothing, ...found }, said);

describe("everything in one answer", () => {
  it.each([
    ["My salary is 45,000 and it comes on the 1st. I have 12,000 in the bank, rent is 10,000, EMIs are 3,000 and 2,500, and I'm saving for a bike, 1 lakh.", "bike", 1_00_000],
    ["నా జీతం 45,000, ఒకటో తేదీన వస్తుంది. బ్యాంక్‌లో 12,000 ఉన్నాయి. అద్దె పది వేలు. EMI 3,000, 2,500. బైక్ కోసం లక్ష రూపాయలు.", "బైక్", 1_00_000],
    ["मेरी सैलरी 45,000 है, एक तारीख को आती है। बैंक में 12,000 हैं, किराया दस हज़ार। EMI 3,000 और 2,500। बाइक के लिए डेढ़ लाख।", "बाइक", 1_50_000],
  ])("%s", (said, name, cost) => {
    expect(read(said, { pay: 45_000, payday: 1, balance: 12_000, rent: 10_000, emis: [3_000, 2_500], goal_name: name, goal_cost: cost }))
      .toEqual({ pay: 45_000, payday: 1, balance: 12_000, rent: 10_000, emi: 5_500, goal: { name, cost } });
  });
  it("leaves out a figure that isn't in the words", () => {
    expect(read("జీతం 45,000. అద్దె 10,000.", { pay: 45_00_000, rent: 10_000, payday: 5 })).toEqual({ rent: 10_000 });
  });
  it("takes the last figure of a correction, and doesn't hear its no as none", () => {
    const said = "Rent is ten thousand, no no, eleven thousand";
    expect(read(said, { rent: 11_000, emis: [0] })).toEqual({ rent: 11_000 });
  });
  it("knows none from not said", () => {
    expect(read("salary 45,000 and no EMIs", { pay: 45_000, emis: [0] })).toEqual({ pay: 45_000, emi: 0 });
    expect(read("జీతం 45,000. EMIలు లేవు.", { pay: 45_000, emis: [0] })).toEqual({ pay: 45_000, emi: 0 });
    expect(read("सैलरी 45,000, कोई EMI नहीं है", { pay: 45_000, emis: [0] })).toEqual({ pay: 45_000, emi: 0 });
    expect(read("salary 45,000", { pay: 45_000, rent: 0, emis: [0], goal_cost: 0 })).toEqual({ pay: 45_000 });
    expect(read("salary 45,000", { pay: 45_000 })).toEqual({ pay: 45_000 });
  });
  it("needs a salary, not a zero", () => expect(read("no salary", { pay: 0 })).toEqual({}));
  it("asks about EMIs when one is wrong, said once but listed twice, or already the total", () => {
    expect(read("EMIs 3,000 and 2,500", { emis: [3_000, 25_000] })).toEqual({});
    expect(read("two EMIs of 3,000", { emis: [3_000, 3_000] })).toEqual({});
    expect(read("EMIs 5,500 in all, 3,000 and 2,500", { emis: [5_500, 3_000, 2_500] })).toEqual({});
  });
  it("adds up electricity and internet, and other spending", () => {
    expect(read("electricity 1,200 and internet 600, recharge 350, shopping 500", { power: [1_200, 600], otherSpending: [350, 500] })).toEqual({ power: 1_800, otherSpending: 850 });
    expect(read("electricity 1,200, tea 50 a day", { power: [12_000], otherSpending: [50] })).toEqual({});
  });
  it("doesn't take a daily or weekly amount for a monthly one", () => {
    expect(read("groceries 4,000, petrol 50 a day", { groceries: 4_000, transport: 50 })).toEqual({ groceries: 4_000 });
  });
  it("keeps the goal, but not a name they didn't say", () => {
    expect(read("a bike for 1 lakh", { goal_name: "Royal Enfield", goal_cost: 1_00_000 })).toEqual({ goal: { name: "", cost: 1_00_000 } });
    expect(read("saving for a bike", { goal_name: "bike" })).toEqual({});
  });
  it("loses only the field that came back wrong", () => {
    expect(picked.parse({ pay: 45_000, rent: "ten", balance: -5, payday: 40 })).toEqual({ ...nothing, pay: 45_000 });
  });
  it("fits Sarvam's limit for rules", () => expect(RULES.length).toBeLessThan(4_000));
});

describe("days in a whole sentence", () => {
  it.each([
    ["it comes on the 25th", [25]], ["twenty fifth of the month", [25]], ["45 thousand on the 1st", [1]], ["saving for a bike", []], ["12 thousand", []], ["last day of the month", [31]],
  ])("%s", (said, days) => expect(daysIn(said)).toEqual(days));
});

describe("having none", () => {
  it.each([["no rent", true], ["EMIs? None at all", true], ["ten thousand no no eleven thousand", false], ["no", false], ["", false]])(
    "%s", (said, none) => expect(saysNone(said)).toBe(none));
});

it("takes a minimum balance only when it was said as its own figure", () => {
  const found = (balance: number, minimum: number) => picked.parse({ balance, minimum, power: [], emis: [], otherSpending: [] });
  expect(answersFrom(found(30_000, 8_000), "30,000 in the bank, keep at least 8,000")).toMatchObject({ balance: 30_000, minimum: 8_000 });
  expect(answersFrom(found(30_000, 30_000), "30,000 in the bank").minimum).toBeUndefined();
});
