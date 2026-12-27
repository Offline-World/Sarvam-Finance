import { beforeEach, describe, expect, it, vi } from "vitest";
import { comparePurchase } from "@/lib/money/purchase";
import { possibleCuts } from "@/lib/money/savings";
import type { ShownRole } from "@/lib/money/roles";
import { plansFor } from "@/lib/money/week-plans";
import { phoneAnswer, PHONE_PRICE } from "../home/board-rows";
import { calendarMonth } from "../app/calendar-month";
import { moneyState } from "../app/plan";
import { getApp, replaceApp, sampleApp, undo, update, type AppState } from "../app/store";
import { acceptPlan } from "./accept";

const names = { category: (id: string) => id, unplanned: "Unplanned", saved: "To goals" };
let saved: Map<string, string>;
beforeEach(() => {
  saved = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
  });
});

const planOf = (app: AppState, id: string) => {
  const found = plansFor(moneyState(app))!;
  if (found.kind === "payments") throw new Error("Payment plans are never saved");
  return found.plans.find((plan) => plan.id === id)!;
};
const accepted = (app: AppState, id: string) => {
  const draft = structuredClone(app);
  acceptPlan(draft, planOf(app, id).change);
  return draft;
};
/** Moved to goals, and left over, in one month. */
const month = (app: AppState, first: string) => {
  const days = calendarMonth(first, app, moneyState(app), names);
  const total = (kind: "in" | "out" | "saved") => Math.round(days.reduce((sum, day) => sum + day[kind], 0));
  return { saved: total("saved"), left: total("in") - total("out") - total("saved") };
};

describe("choosing a plan", () => {
  it.each<[ShownRole, string]>([["me", "first"], ["me", "more"], ["delivery", "move"], ["delivery", "cushion"]])(
    "%s, %s: saves exactly what was shown", (role, id) => {
      const app = sampleApp(role);
      expect(moneyState(accepted(app, id))).toEqual(planOf(app, id).state);
    });

  it("doesn't count cuts twice", () => {
    const app = sampleApp("me");
    app.kept = possibleCuts(moneyState(app)).map((cut) => ({ ...cut, itemId: cut.id }));
    const plan = planOf(app, "more");
    const after = accepted(app, "more");
    expect(after.core.monthlySaving).toBeLessThan(plan.state.monthlySaving);
    expect(moneyState(after)).toEqual(plan.state);
    expect(moneyState(after).monthlySaving).toBe(plan.change.monthlySaving);
  });

  it("can be undone", () => {
    replaceApp(sampleApp("me"));
    const before = getApp();
    update((draft) => acceptPlan(draft, planOf(before, "more").change), "This is your plan now");
    expect(getApp().core.monthlySaving).toBe(18_200);
    undo();
    expect(getApp()).toEqual(before);
  });

  it("still works when the browser refuses to save", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    replaceApp(sampleApp("me"));
    vi.stubGlobal("localStorage", {
      getItem: () => null,
      setItem: () => {
        throw new Error("storage is off");
      },
    });
    update((draft) => acceptPlan(draft, planOf(getApp(), "more").change), "This is your plan now");
    expect(getApp().core.monthlySaving).toBe(18_200);
  });
});

describe("months before the plan was chosen", () => {
  it("leaves December as it was, and changes January", () => {
    const app = sampleApp("me");
    const after = accepted(app, "more");
    expect(month(after, "2026-12-01")).toEqual({ saved: 15_000, left: 2_580 });
    expect(month(after, "2027-01-01")).toEqual({ saved: 18_200, left: -260 });
  });

  it("keeps the first amount when two plans are chosen on one day", () => {
    const twice = accepted(accepted(sampleApp("me"), "first"), "more");
    acceptPlan(twice, { monthlySaving: 10_000 });
    expect(month(twice, "2026-12-01").saved).toBe(15_000);
    expect(month(twice, "2027-01-01").saved).toBe(10_000);
  });

  it("remembers each amount for its own days", () => {
    const app = { ...sampleApp("me"), savingBefore: [
      { through: "2026-11-30", monthlySaving: 9_000, savingDay: 2 },
      { through: "2026-12-20", monthlySaving: 12_000, savingDay: 5 },
    ] };
    expect(["2026-11-01", "2026-12-01"].map((first) => month(app, first).saved)).toEqual([9_000, 12_000]);
  });
});

it("moves the best day for the demo's 40,000 phone only when more is saved", () => {
  const app = sampleApp("me");
  const answers = [app, accepted(app, "first"), accepted(app, "more")].map((one) => {
    const [best] = comparePurchase(moneyState(one), { price: PHONE_PRICE });
    return [best.kind, best.payments[0].date, best.pausedMonths, phoneAnswer(moneyState(one)).days];
  });
  expect(answers).toEqual([
    ["wait", "2027-10-02", 0, 61],
    ["wait", "2027-10-02", 0, 61],
    // With almost nothing left over each month, only pausing the goals makes room.
    ["saveUp", "2027-02-02", 2, 62],
  ]);
});
