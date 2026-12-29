import { describe, expect, it } from "vitest";
import { SHOWN_ROLES } from "@/lib/money/roles";
import { validateMoneyState } from "@/lib/money/validate";
import { weekdayOf } from "@/lib/money/weekdays";
import { compareSlowWeek } from "@/lib/money/slow-week";
import { translate, type Language, type TextKey } from "@/i18n";
import { ownApp } from "../app/own-numbers";
import { sampleApp, todayInIndia } from "../app/store";
import { nextOn, PAGE_FOR, planOf, readRole, stepsFor, type Given } from "./plan";
import { sentence } from "./readback";
import { spokenRequest } from "./spoken-request";

const core = (role: (typeof SHOWN_ROLES)[number], given: Given) => {
  const plan = planOf(role, given, "en");
  if ("error" in plan) throw new Error(plan.error);
  expect(() => validateMoneyState(plan.core)).not.toThrow();
  return plan.core;
};

describe("who someone is", () => {
  const names = (language: Language) =>
    Object.fromEntries((["homeTypeMe", "homeTypeDelivery", "homeTypeBusiness"] as TextKey[]).map((key, i) => [SHOWN_ROLES[i], translate(language, key)])) as Parameters<typeof readRole>[1];
  it.each([
    ["en", "I get a monthly salary", "me"], ["en", "I'm a delivery boy", "delivery"], ["en", "I run a small shop", "business"],
    ["te", "నాకు నెల జీతం వస్తుంది", "me"], ["te", "డెలివరీ చేస్తాను", "delivery"], ["te", "నాకు షాపు ఉంది", "business"],
    ["hi", "मेरी सैलरी आती है", "me"], ["hi", "मैं डिलीवरी करता हूँ", "delivery"], ["hi", "मेरी दुकान है", "business"],
    ["en", "I deliver for a shop", null], ["en", "hello", null],
  ] as const)("%s: %s", (language, said, role) => expect(readRole(said, names(language))).toBe(role));
});

describe("a rider's plan", () => {
  const given: Given = { week: 5_000, balance: 4_000, minimum: 1_000, rent: 4_500, emi: 0, transport: 3_000, eatingOut: 0, groceries: 2_000, otherSpending: 0 };
  it("is paid every Monday, with no salary", () => {
    const { recurring, dated, minimumBalance, today } = core("delivery", given);
    expect(recurring.map(({ name, amount }) => [name, amount])).toEqual([["Rent", 4_500]]);
    expect(dated!.every(({ date, amount }) => weekdayOf(date) === 1 && amount === 5_000)).toBe(true);
    expect(dated![0].date > today).toBe(true);
    expect(minimumBalance).toBe(1_000);
  });
  it("can be checked for a slow week", () => expect(compareSlowWeek(core("delivery", given))?.usual.payoutAmount).toBe(5_000));
});

describe("a shop's plan", () => {
  const given: Given = { balance: 90_000, minimum: 10_000, staff: 50_000, staffDay: 5, supplier: 0, customer: 30_000, customerDay: 12 };
  it("has only the payments they gave, on the next such date", () => {
    expect(core("business", given).dated).toEqual([
      { id: "payroll", name: "Payroll", direction: "out", amount: 50_000, date: nextOn(5) },
      { id: "customer", name: "Customer payment", direction: "in", amount: 30_000, date: nextOn(12) },
    ]);
  });
  it("leaves the sample's order behind", () => expect(ownApp(sampleApp("business"), core("business", given)).orders).toEqual([]));
  it("asks for a date only when there is an amount", () => {
    expect(stepsFor("business", { supplier: 0 })).not.toContain("supplierDay");
    expect(stepsFor("business", { supplier: 100 })).toContain("supplierDay");
  });
});

it("takes the next time a day comes, and never today", () => {
  expect(nextOn(5, "2026-12-29")).toBe("2027-01-05");
  expect(nextOn(29, "2026-12-29")).toBe("2027-01-29");
  expect(nextOn(31, "2026-12-29")).toBe("2026-12-31");
  expect(nextOn(31, "2027-01-31")).toBe("2027-02-28");
  expect(nextOn(5) > todayInIndia()).toBe(true);
});

it("opens the page that fits", () => expect(PAGE_FOR).toEqual({ me: "/today", delivery: "/today", business: "/dispatch" }));

it("reads a rider's and a shop's answers back", () => {
  const rider = spokenRequest.parse({
    kind: "checkRider", language: "en", week: 5_000, balance: 4_000, rent: 0, emi: 0, groceries: 0, transport: 3_000, eatingOut: 0, otherSpending: 0, minimum: 1_000,
  });
  expect(sentence(rider)).toContain("You earn ₹5,000 in a usual week. You have ₹4,000 in the bank. Your spending each month is Transport ₹3,000.");
  const shop = spokenRequest.parse({ kind: "checkShop", language: "en", balance: 90_000, minimum: 10_000, staff: { amount: 50_000, on: "2027-01-05" }, supplier: null, customer: null });
  expect(sentence(shop)).toContain("You pay your staff ₹50,000 on 5 January 2027. I’ll always keep ₹10,000");
});
