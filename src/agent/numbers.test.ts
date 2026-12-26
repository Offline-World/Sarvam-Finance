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
