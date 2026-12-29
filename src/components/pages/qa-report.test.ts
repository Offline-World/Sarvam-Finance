import { describe, expect, it } from "vitest";
import { attachConfirmedPaperToOrders, wrongInvoice } from "@/documents/kinds/match-order";
import { sampleDeliveryProof } from "@/documents/kinds/samples";
import { translate, type Language } from "@/i18n";
import { afterPayday } from "@/lib/money/dates";
import { isHeld, sampleOrders } from "@/lib/money/orders";
import { readOwnNumbers } from "../app/own-numbers";
import { readChange, readNew, linesOf } from "../priya/change";
import { readAmount, readDay, readGoal, readTotal, saysMinus, withoutMinus } from "../priya/heard";
import { answersFrom, picked } from "../priya/told";
import { sampleApp } from "../app/store";

/** The bugs in the black-box QA report of 29 December 2026, by their numbers there. */
describe("PF-01: a proof with another order's invoice", () => {
  const release = (change: object) => {
    const { orders, releasedOrder } = attachConfirmedPaperToOrders({ ...sampleDeliveryProof(), ...change }, "paper", sampleOrders());
    return { released: releasedOrder, held: isHeld(orders[0]) };
  };
  it.each([
    ["both right", {}, true],
    ["written another way", { orderNumber: "PO-204", invoiceNumber: "inv 204" }, true],
    ["only the order", { invoiceNumber: null }, true],
    ["only the invoice", { orderNumber: null }, true],
    ["wrong invoice", { invoiceNumber: "INV-999" }, false],
    ["wrong order", { orderNumber: "999" }, false],
    ["neither", { orderNumber: null, invoiceNumber: null }, false],
    ["not signed", { signed: false }, false],
  ])("%s", (_, change, released) => expect(release(change)).toEqual({ released, held: !released }));
  it("names both invoices", () =>
    expect(wrongInvoice({ ...sampleDeliveryProof(), invoiceNumber: "INV-999" }, sampleOrders())).toMatchObject({ said: "INV-999", known: "INV-204" }));
});

describe("PF-02: an amount below zero", () => {
  it.each(["-10000", "−10000", "₹-10000", "-₹10,000", "- 10000", "minus 10000", "minus ten thousand", "మైనస్ 10000", "माइनस दस हज़ार", "salary -10000"])("%s isn't 10,000", (said) => {
    expect(saysMinus(said)).toBe(true);
    expect([readAmount(said), readTotal(said), readTotal(said, { everyday: true }), readGoal(said)]).toEqual([null, null, null, null]);
    expect(readAmount(withoutMinus(said))).toBe(10_000);
  });
  it.each(["10,000", "rent - 10,000", "10000 rupees", "₹10000"])("%s still is", (said) => expect(readAmount(said)).toBe(10_000));
  it("isn't a date, or a change to the plan", () => {
    expect(readDay("-5")).toBeNull();
    const lines = linesOf(sampleApp("me"), "en");
    const salary = lines.find(({ id }) => id === "salary")!;
    expect(readChange("salary is now -50000", lines, "en")).toHaveProperty("needsAmount");
    expect(readNew("-50000", salary, lines, "en")).toBeNull();
    // What she then asks about.
    expect(readChange(withoutMinus("salary is now -50000"), lines, "en")).toMatchObject({ change: { to: 50_000 } });
    expect(readNew(withoutMinus("minus 50000"), salary, lines, "en")).toMatchObject({ to: 50_000 });
  });
  it("is left out when everything is said at once", () =>
    expect(answersFrom(picked.parse({ pay: 45_000, balance: 2_000, power: [], emis: [], otherSpending: [] }), "My salary is 45,000. My balance is minus 2,000.")).toEqual({ pay: 45_000 }));
});

describe("PF-03: a bill without a day", () => {
  it.each([[1, 3], [15, 17], [28, 30], [29, 31], [30, 1], [31, 2]])("payday %i gives %i", (payday, day) => expect(afterPayday(payday, 2)).toBe(day));
  it("is two days after payday in the form", () => {
    const form = new FormData();
    for (const [name, value] of Object.entries({ balance: "10000", minimum: "5000", pay: "10000", payday: "31", "bill-name-a": "Rent", "bill-amount-a": "1000", "bill-day-a": "" })) form.set(name, value);
    const read = readOwnNumbers(form, { bills: ["a"], goals: [] }, { salary: "Salary", other: "Other" });
    expect("core" in read && read.core.recurring.map(({ name, day }) => [name, day])).toEqual([["Salary", 31], ["Rent", 2]]);
  });
});

it.each(["en", "te", "hi"] as Language[])("PF-07 and PF-08 in %s: no money moved, and the minimum itself is fine", (language) => {
  expect(translate(language, "bizReleased", { n: 204 })).not.toMatch(/its payment is released/);
  for (const key of ["why_yes", "todayAbove"] as const) expect(translate(language, key, { m: "₹5,000" })).not.toMatch(/above|పైనే|ऊपर/);
});
