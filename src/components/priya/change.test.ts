import { describe, expect, it } from "vitest";
import { sampleApp, type AppState } from "../app/store";
import { apply, linesOf, readChange, readNew, readYes, saferSaving } from "./change";
import { planFrom } from "./plan";

function mine(language: "en" | "te" | "hi" = "en"): AppState {
  const plan = planFrom({ pay: 45_000, payday: 1, balance: 12_000, minimum: 5_000, rent: 10_000, power: 1_200, emi: 4_000, groceries: 4_000, transport: 1_500, eatingOut: 2_000, otherSpending: 0, goal: { name: language === "en" ? "Bike" : language === "te" ? "బైక్" : "बाइक", cost: 1_00_000 }, saving: 8_400 }, language);
  if ("error" in plan) throw new Error(plan.error);
  const app: AppState = { ...sampleApp("me", language), mode: "own", edited: true, entries: [], core: plan.core };
  app.core.recurring.push({ id: "gym", name: language === "en" ? "Gym" : language === "te" ? "జిమ్" : "जिम", direction: "out", amount: 1_500, day: 10, flexibility: "stoppable" });
  return app;
}
/** What she understood, in short: which line, and its new amount. */
const meant = (said: string, language: "en" | "te" | "hi" = "en") => {
  const read = readChange(said, linesOf(mine(language), language), language);
  if (!read) return null;
  if ("needsAmount" in read) return [read.needsAmount.kind === "new" ? `new ${read.needsAmount.name}` : read.needsAmount.id, "?"];
  const { target } = read.change;
  return [target.kind === "new" ? `new ${target.name}` : target.id, "remove" in read.change ? "remove" : read.change.to];
};

describe("what changed", () => {
  it.each([
    ["My salary is now 50,000", ["salary", 50_000]], ["I got a hike of 5000", ["salary", 50_000]], ["salary increased to 52,000", ["salary", 52_000]], ["salary increased by 5000", ["salary", 50_000]],
    ["my salary went down to 40,000", ["salary", 40_000]], ["salary from 45,000 to 48,000", ["salary", 48_000]], ["Rent went up by 2,000", ["rent", 12_000]], ["rent 12000", ["rent", 12_000]],
    ["EMI is 6000 now", ["emi", 6_000]], ["I stopped the gym", ["gym", "remove"]], ["groceries are 150 a day", ["groceries", 4_563]], ["petrol went up by 500", ["transport", 2_000]],
    ["my bank balance is 20,000", ["balance", 20_000]], ["my bank balance is 0", ["balance", 0]], ["minimum balance 3000", ["minimum", 3_000]], ["I can save 10,000", ["saving", 10_000]], ["the bike costs 1.2 lakh", ["goal", 1_20_000]],
    ["add a new Netflix bill 650", ["new Netflix", 650]], ["new car EMI 9000", ["new Car emi", 9_000]], ["electricity bill is 1500", ["power", 1_500]], ["change my rent", ["rent", "?"]], ["my new salary is 50,000", ["salary", 50_000]], ["add 2,000 to my rent", ["rent", 12_000]],
  ])("%s", (said, want) => expect(meant(said)).toEqual(want));
  it.each([
    ["జీతం 50,000 అయింది", ["salary", 50_000]], ["నా జీతం 5 వేలు పెరిగింది", ["salary", 50_000]], ["జీతం 5,000 తగ్గింది", ["salary", 40_000]], ["అద్దె 2,000 పెరిగింది", ["rent", 12_000]],
    ["అద్దె పన్నెండు వేలు అయింది", ["rent", 12_000]], ["EMI ఇప్పుడు 6,000", ["emi", 6_000]], ["జిమ్ ఆపేశాను", ["gym", "remove"]], ["కిరాణా నెలకు 5,000", ["groceries", 5_000]],
    ["బ్యాంక్‌లో 20,000 ఉన్నాయి", ["balance", 20_000]], ["కొత్త కార్ EMI 9,000", ["new కార్ emi", 9_000]], ["జీతం మారింది", ["salary", "?"]],
  ])("%s", (said, want) => expect(meant(said, "te")).toEqual(want));
  it.each([
    ["सैलरी 50,000 हो गई", ["salary", 50_000]], ["सैलरी 5 हज़ार बढ़ गई", ["salary", 50_000]], ["किराया 2,000 बढ़ गया", ["rent", 12_000]], ["किराया 9,000 हो गया", ["rent", 9_000]],
    ["जिम बंद कर दिया", ["gym", "remove"]], ["राशन 5,000 लगता है", ["groceries", 5_000]], ["सैलरी 5,000 कम हो गई", ["salary", 40_000]],
  ])("%s", (said, want) => expect(meant(said, "hi")).toEqual(want));
  it.each([
    ["en", "my salary was incremented by 50,000", 95_000], ["en", "my salary is incremented by 50000", 95_000], ["en", "I got an increment of 50,000", 95_000],
    ["en", "I got an increment of 50,000 to my salary", 95_000], ["en", "my salary increased 50,000", 95_000], ["en", "salary incremented to 50,000", 50_000],
    ["en", "salary decreased by 40,000", 5_000], ["en", "salary decreased to 40,000", 40_000],
    ["te", "నా జీతం 50,000 పెరిగింది", 95_000], ["te", "జీతం యాభై వేలు పెరిగింది", 95_000], ["te", "నా జీతానికి 50,000 ఇంక్రిమెంట్ వచ్చింది", 95_000],
    ["te", "జీతం 50,000కి పెరిగింది", 50_000], ["te", "జీతం పెరిగి 50,000 అయింది", 50_000],
    ["hi", "मेरी सैलरी 50,000 बढ़ गई", 95_000], ["hi", "सैलरी में 50,000 का इंक्रीमेंट हुआ", 95_000], ["hi", "सैलरी बढ़कर 50,000 हो गई", 50_000],
  ] as const)("a rise or the new amount, %s: %s", (language, said, to) => expect(meant(said, language)).toEqual(["salary", to]));
  it.each(["hello", "50,000", "something changed", "add a new goal", "no, that's all"])("asks again: %s", (said) => expect(meant(said)).toBeNull());
  it("shows everyday spending in the person's language", () => {
    expect(linesOf(mine("te"), "te").find(({ id }) => id === "groceries")!.name).toBe("కిరాణా");
  });
  it("doesn't pick one of two EMIs, and never removes the salary", () => {
    const app = mine();
    app.core.recurring.push({ id: "car", name: "Car EMI", direction: "out", amount: 9_000, day: 5, flexibility: "fixed" });
    const lines = linesOf(app, "en");
    expect(readChange("car EMI is 9500", lines, "en")).toMatchObject({ change: { target: { id: "car" }, to: 9_500 } });
    expect(meant("I stopped my salary")).toEqual(["salary", "?"]);
  });
});

describe("her next questions", () => {
  const lines = linesOf(mine(), "en");
  const [salary, gym] = ["salary", "gym"].map((id) => lines.find((line) => line.id === id)!);
  it("reads a bare amount, a correction and a different line", () => {
    expect(readNew("50,000", salary, lines, "en")).toEqual({ target: salary, to: 50_000 });
    expect(readNew("no, 52,000", salary, lines, "en")).toEqual({ target: salary, to: 52_000 });
    expect(readNew("rent is 12,000", salary, lines, "en")).toMatchObject({ target: { id: "rent" }, to: 12_000 });
    expect(readNew("I stopped it", gym, lines, "en")).toEqual({ target: gym, remove: true });
    expect(readNew("Netflix 650", { kind: "new", name: "New bill" }, lines, "en")).toEqual({ target: { kind: "new", name: "Netflix" }, to: 650 });
  });
  it.each(["yes", "no", "hmm"])("doesn't take %s for a change", (said) => expect(readNew(said, gym, lines, "en")).toBeNull());
  it.each(["Yes", "ok", "అవును", "సరే, మార్చండి", "हाँ", "ठीक है"])("yes: %s", (said) => expect(readYes(said)).toBe(true));
  it.each(["No", "don't change it", "వద్దు", "మార్చొద్దు", "नहीं", "मत बदलो", "अभी नहीं, ठीक है"])("no: %s", (said) => expect(readYes(said)).toBe(false));
  it("isn't sure about anything else", () => expect(readYes("hmm")).toBeNull());
});

describe("changing the plan", () => {
  const change = (said: string) => {
    const app = mine();
    const before = structuredClone(app);
    const read = readChange(said, linesOf(app, "en"), "en");
    if (!read || !("change" in read)) throw new Error(`Not understood: ${said}`);
    apply(app, read.change);
    return { app, before };
  };
  it("changes one amount and leaves everything else as it was", () => {
    const { app, before } = change("Rent went up by 2,000");
    expect(app.core.recurring.find(({ id }) => id === "rent")!.amount).toBe(12_000);
    before.core.recurring.find(({ id }) => id === "rent")!.amount = 12_000;
    expect(app).toEqual(before);
  });
  it("removes and adds bills without touching the rest", () => {
    expect(change("I stopped the gym").app.core.recurring.map(({ id }) => id)).toEqual(["salary", "rent", "power", "emi"]);
    const { app } = change("add a new Netflix bill 650");
    expect(app.core.recurring.at(-1)).toMatchObject({ name: "Netflix", amount: 650, day: 3, direction: "out" });
    expect(app.core.goals).toHaveLength(1);
  });
  it("drops a cut that was worked out from the old amount", () => {
    const app = mine();
    app.kept = [{ id: "x", itemId: "gym", name: "Gym", kind: "stop", savedPerMonth: 1_500 }];
    apply(app, { target: linesOf(app, "en").find(({ id }) => id === "gym")!, to: 2_000 });
    expect(app.kept).toEqual([]);
  });
  it("says when the saving is no longer safe, and to what it should come down", () => {
    expect(saferSaving(mine())).toBeNull();
    const { app } = change("my salary went down to 27,000");
    const safer = saferSaving(app)!;
    expect(safer.now).toBe(8_400);
    expect(safer.to).toBeLessThan(8_400);
    app.core.monthlySaving = safer.to;
    expect(saferSaving(app)).toBeNull();
  });
});
