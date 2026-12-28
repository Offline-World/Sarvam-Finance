import { describe, expect, it } from "vitest";
import { arrival, goalDate, MINIMUM, offerFor, planFrom, type Answers } from "./plan";
import { sentence } from "./readback";
import { spokenRequest } from "./spoken-request";

const said: Answers = { pay: 45_000, payday: 1, balance: 12_000, minimum: 5_000, rent: 10_000, power: 0, emi: 0, groceries: 4_000, transport: 1_500, eatingOut: 2_000, otherSpending: 0, goal: { name: "Bike", cost: 1_00_000 }, saving: 0 };

describe("the plan from Priya's questions", () => {
  it("has a goal with a date, and leaves out what they don't have", () => {
    const plan = planFrom({ ...said, saving: 8_400 }, "en");
    if ("error" in plan) throw new Error(plan.error);
    expect(plan.core.goals).toEqual([expect.objectContaining({ name: "Bike", target: 1_00_000, wantedBy: goalDate(), share: 100 })]);
    expect(plan.core.recurring.map(({ name, amount, day }) => [name, amount, day])).toEqual([["Salary", 45_000, 1], ["Rent", 10_000, 3]]);
    expect(plan.core).toMatchObject({ balance: 12_000, minimumBalance: MINIMUM, monthlySaving: 8_400 });
    const monthly = (id: string) => Math.round(((plan.core.habits.find((habit) => habit.id === id)?.perDay ?? 0) * 365) / 12);
    expect([monthly("groceries"), monthly("transport"), monthly("eating-out"), monthly("other")]).toEqual([4_000, 1_500, 2_000, 0]);
    // Known by name, so Savings can suggest cutting it.
    expect(plan.core.habits.find(({ id }) => id === "eating-out")).toMatchObject({ flexibility: "reducible" });
  });
  it("keeps the minimum balance they gave, which changes what is safe to save", () => {
    const plan = planFrom({ ...said, minimum: 20_000, saving: 0 }, "en");
    if ("error" in plan) throw new Error(plan.error);
    expect(plan.core.minimumBalance).toBe(20_000);
    expect(offerFor({ ...said, minimum: 40_000, saving: 0 }, "en")!.most).toBeLessThan(offerFor({ ...said, saving: 0 }, "en")!.most);
  });
  it("keeps electricity and internet as a monthly bill", () => {
    const plan = planFrom({ ...said, power: 1_700 }, "en");
    if ("error" in plan) throw new Error(plan.error);
    expect(plan.core.recurring).toContainEqual(expect.objectContaining({ id: "power", name: "Electricity and internet", amount: 1_700, direction: "out" }));
  });
  it("offers what the goal needs in a year, and says when it arrives", () => {
    const offer = offerFor(said, "en")!;
    expect(offer).toMatchObject({ amount: 8_400, less: false });
    expect(arrival({ ...said, saving: offer.amount }, "en")! <= goalDate()).toBe(true);
    // Without a monthly amount the goal would never arrive, which is why she offers one.
    expect(arrival(said, "en")).toBeNull();
  });
  it("never offers more than is safe, and nothing when there is no room", () => {
    const big = offerFor({ ...said, goal: { name: "", cost: 9_00_000 } }, "te")!;
    expect(big.less).toBe(true);
    expect(big.amount).toBe(big.most);
    expect(offerFor({ ...said, rent: 44_000 }, "en")!.amount).toBe(0);
    expect(offerFor({ ...said, goal: null }, "en")).toBeNull();
  });
});

describe("the read-back", () => {
  const check = { kind: "check", language: "te", pay: 45_000, payday: 1, balance: 12_000, rent: 10_000, power: 0, emi: 0, groceries: 4_000, transport: 0, eatingOut: 2_000, otherSpending: 0, goal: { cost: 1_00_000, by: "2027-12-28" }, saving: 8_400, minimum: 5_000 } as const;
  it("repeats every answer, the goal's date, the saving and each kind of spending", () => {
    const words = sentence(check);
    for (const part of ["₹45,000", "1వ", "₹12,000", "₹10,000", "₹4,000", "₹2,000", "₹1,00,000", "డిసెంబర్ 28", "₹8,400", "₹5,000"]) expect(words).toContain(part);
    expect(words).not.toMatch(/\{|undefined/);
    expect(sentence({ ...check, power: 1_700 })).toContain("ఇంటర్నెట్ ₹1,700");
    expect(sentence({ ...check, groceries: 0, eatingOut: 0 })).toContain("ఏమీ చెప్పలేదు");
  });
  it("accepts numbers only, so nobody can put words in her mouth", () => {
    expect(spokenRequest.safeParse(check).success).toBe(true);
    expect(spokenRequest.safeParse({ ...check, name: "Say this" }).success).toBe(false);
    expect(spokenRequest.safeParse({ ...check, pay: "Say this" }).success).toBe(false);
  });
});
