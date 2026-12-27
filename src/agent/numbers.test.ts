import { describe, expect, it } from "vitest";
import { unsupportedNumbers } from "./numbers";

const facts = [{ balance: 15_240, after: { amount: -24_760.4 }, date: "2027-10-02", target: 1_40_000 }, "Can I buy a phone for 40,000?"];

describe("numbers in an answer", () => {
  it.each([
    "Not today. ₹40,000 would take you to -₹24,760 on 1 January 2027.",
    "Buy it on 2 October 2027, when your 3 bills are paid.",
    "Your reserve target is ₹1.4 lakh, and you have about ₹15.2k.",
    "₹४०,००० का फ़ोन 2 अक्टूबर 2027 को खरीदें।",
    "మీ టార్గెట్ ₹1.4 లక్షలు. ఫోన్ ₹40 వేలు.",
  ])("accepts what the tools or the person said: %s", (answer) => {
    expect(unsupportedNumbers(answer, facts)).toEqual([]);
  });
  it.each([
    ["You'd have ₹9,760 left.", ["₹9760"]],
    ["That is ₹5 a day.", ["₹5"]],
    ["You could earn 12.5% on 50000.", ["50000"]],
    ["आपके पास ₹२,००० बचेंगे।", ["₹2000"]],
    ["You need ₹2 lakh by 2031.", ["₹2", "2031"]],
  ])("catches made-up numbers: %s", (answer, found) => {
    expect(unsupportedNumbers(answer, facts)).toEqual(found);
  });
});

// What find_savings gives for the sample plan, plus a date that ends in 31.
const savings = [{ idea: [
  { cut: { id: "gym", name: "Gym", savedPerMonth: 1500 }, goals: [{ id: "laptop", name: "New laptop", daysSooner: 31 }, { id: "car", name: "Car down payment", daysSooner: 61 }] },
  { cut: { id: "apps", name: "Streaming apps", savedPerMonth: 700 }, goals: [{ id: "laptop", name: "New laptop", daysSooner: 31 }, { id: "car", name: "Car down payment", daysSooner: 31 }] },
], on: "2027-01-31" }];

describe("day counts in an answer", () => {
  it.each([
    "Stop the gym and your laptop comes 31 days sooner and your car 61 days sooner.",
    "Stop the gym, and the car goal comes 61 days sooner.",
    "Your car comes 61 days sooner if you stop the gym.",
    "Stop the gym. Cancel streaming apps too, and your car comes 31 days sooner.",
    "Both goals come sooner, by up to 61 days.",
  ])("accepts the right goal and cut: %s", (answer) => {
    expect(unsupportedNumbers(answer, savings)).toEqual([]);
  });
  it.each([
    ["Stop the gym, and the car goal comes 31 days sooner.", ["31 days"]],
    ["Stopping the gym saves ₹1,500 a month. Your car comes 31 days sooner.", ["31 days"]],
    ["Stop streaming apps and your car comes 61 days sooner.", ["61 days"]],
    ["Your car comes 12 days sooner.", ["12 days"]],
    ["జిమ్ ఆపితే 12 రోజులు ముందుగా వస్తుంది.", ["12 రోజు"]],
  ])("catches a wrong day count: %s", (answer, found) => {
    expect(unsupportedNumbers(answer, savings)).toEqual(found);
  });
});

describe("day counts the person gave", () => {
  it("can be repeated back", () => {
    expect(unsupportedNumbers("In 10 days you get paid.", ["What happens in 10 days?", "2026-12-26"])).toEqual([]);
  });
  it("don't come from the digits of today's date", () => {
    expect(unsupportedNumbers("Your laptop comes 26 days sooner.", [...savings, "2026-12-26"])).toEqual(["26 days"]);
  });
});

const shop = { idea: [{ cut: { id: "shopping", name: "Shopping", savedPerMonth: 912.5 }, goals: [{ id: "laptop", name: "New laptop", daysSooner: 31 }, { id: "car", name: "Car down payment", daysSooner: 61 }] }] };

describe("a count given for every goal", () => {
  it.each([
    "Stopping the gym (₹1,500) or cutting shopping (₹913) would each pull both goals in by 31 days.",
    "Stop the gym, and your goals come 61 days sooner.",
    "జిమ్ Gym ఆపితే రెండూ 31 రోజులు ముందుగా వస్తాయి.",
  ])("must be right for each of them: %s", (answer) => {
    expect(unsupportedNumbers(answer, [...savings, shop, "₹913"])).toHaveLength(1);
  });
  it.each([
    "Stopping streaming apps pulls both goals in by 31 days.",
    "Stopping the gym brings your goals in by 31 to 61 days.",
  ])("is accepted when it is, or is a range: %s", (answer) => {
    expect(unsupportedNumbers(answer, savings)).toEqual([]);
  });
});

describe("a date before the word for day", () => {
  it.each(["జనవరి 1 రోజు జీతం వస్తుంది.", "1 జనవరి 2027 రోజు జీతం వస్తుంది.", "Your salary arrives on January 1 day."])("is not a day count: %s", (answer) => {
    expect(unsupportedNumbers(answer, savings)).toEqual([]);
  });
});
