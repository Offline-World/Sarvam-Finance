import { describe, expect, it } from "vitest";
import { newAmount, readYes } from "./change";
import { readAmount, readDay, readSpending, readTotal } from "./heard";

describe("amounts in the other eight languages", () => {
  it.each([
    ["45,000 ரூபாய்", 45_000], ["45 ஆயிரம்", 45_000], ["௪௫ ஆயிரம்", 45_000], ["2 லட்சம்", 2_00_000],
    ["45 ಸಾವಿರ", 45_000], ["೪೫ ಸಾವಿರ", 45_000], ["45 ആയിരം", 45_000], ["1.5 ലക്ഷം", 1_50_000],
    ["45 हजार रुपये", 45_000], ["৪৫ হাজার", 45_000], ["1 লাখ 20 হাজার", 1_20_000], ["45 હજાર", 45_000], ["૪૫,૦૦૦", 45_000],
    ["45 ਹਜ਼ਾਰ", 45_000], ["੪੫੦੦੦", 45_000], ["45 ହଜାର", 45_000], ["୪୫,୦୦୦ ଟଙ୍କା", 45_000],
  ])("reads %s", (said, amount) => expect(readAmount(said)).toBe(amount));

  // One of these read as 1,000 or 500 would put a wrong salary in someone's plan.
  it.each(["ஐம்பதாயிரம்", "45 ஆயிரத்து ஐநூறு", "ಐವತ್ತು ಸಾವಿರ", "അമ്പതിനായിരം", "पन्नास हजार", "पाचशे", "পঞ্চাশ হাজার", "পাঁচশ", "પચાસ હજાર", "પાંચસો", "ਪੰਜਾਹ ਹਜ਼ਾਰ", "ପଚାଶ ହଜାର"])(
    "asks again after %s", (said) => expect(readAmount(said)).toBeNull());

  it.each(["இல்லை", "ಇಲ್ಲ", "ഇല്ല", "नाही", "না", "નથી", "ਨਹੀਂ", "ନାହିଁ"])("hears none in %s", (said) => {
    expect(readAmount(said)).toBe("none");
    expect(readYes(said)).toBe(false);
  });
  it.each(["ஆம்", "ಹೌದು", "അതെ", "होय", "হ্যাঁ", "હા", "ਹਾਂ", "ହଁ"])("hears yes in %s", (said) => expect(readYes(said)).toBe(true));

  it("turns a day or a week into a month", () => {
    expect(readSpending("ஒரு நாளைக்கு 60")).toBe(1_825);
    expect(readSpending("সপ্তাহে 600")).toBe(2_600);
  });
  it("asks again when several amounts are said, and reads a date", () => {
    expect(readTotal("350 அல்லது 500", { everyday: true })).toBeNull();
    expect(readDay("5-ஆம் தேதி")).toBe(5);
    expect(readDay("১০ তারিখ")).toBe(10);
  });
  it("asks for the new amount when a rise could mean two things", () => {
    const rent = { kind: "bill" as const, id: "rent", name: "Rent", amount: 12_000 };
    expect(newAmount("வாடகை 2,000 உயர்ந்தது", rent)).toBeNull();
    expect(newAmount("14,000", rent)).toBe(14_000);
  });
});
