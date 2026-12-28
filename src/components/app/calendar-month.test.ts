import { describe, expect, it, vi } from "vitest";
import { forecast } from "@/lib/money/forecast";
import type { ShownRole } from "@/lib/money/roles";
import { calendarMonth } from "./calendar-month";
import { moneyState } from "./plan";
import { sampleApp, type AppState } from "./store";

const names = { category: (id: string) => id, unplanned: "Unplanned", saved: "To goals" };

const month = (app: AppState, first: string) => calendarMonth(first, app, moneyState(app), names);

/** The four figures above the calendar, rounded as they are shown. */
function totals(app: AppState, first: string) {
  const days = month(app, first);
  const total = (kind: "in" | "out" | "saved") => Math.round(days.reduce((sum, day) => sum + day[kind], 0));
  const [earned, spent, saved] = [total("in"), total("out"), total("saved")];
  return [earned, spent, saved, earned - spent - saved];
}

describe("calendarMonth totals for the samples", () => {
  it.each<[ShownRole, string, number[]]>([
    ["me", "2026-12-01", [65_000, 47_420, 15_000, 2_580]],
    ["me", "2027-01-01", [65_000, 47_060, 15_000, 2_940]],
    ["delivery", "2026-12-01", [5_200, 2_100, 0, 3_100]],
    ["delivery", "2027-01-01", [20_800, 20_420, 0, 380]],
    ["business", "2026-12-01", [0, 0, 0, 0]],
    ["business", "2027-01-01", [0, 125_000, 0, -125_000]],
  ])("%s, month of %s: earnings, expenses, goals, left", (role, first, expected) => {
    expect(totals(sampleApp(role), first)).toEqual(expected);
  });

  it("counts only the days still to come when income is dated", () => {
    const days = month(sampleApp("delivery"), "2026-12-01");
    expect(days.filter((day) => day.items.length > 0).map((day) => day.date)).toEqual([
      "2026-12-27",
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
    ]);
  });

  it("still shows what a rider logged on a day that has passed", () => {
    const app = sampleApp("delivery");
    app.entries = [{ id: "one", date: "2026-12-20", direction: "out", category: "groceries", amount: 300 }];
    expect(totals(app, "2026-12-01")).toEqual([5_200, 2_400, 0, 2_800]);
  });

  it("keeps the bills of earlier days when income comes monthly", () => {
    const rent = month(sampleApp("me"), "2026-12-01").find((day) => day.date === "2026-12-03");
    expect(rent?.items.map((item) => item.name)).toContain("Rent");
  });

  it("keeps the old bill on the days before a change, and the new one from today", async () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
    const { getApp, update } = await import("./store");
    const rentOn = (first: string) =>
      month(getApp(), first).flatMap((day) => day.items).find((item) => item.name.startsWith("Rent"))?.amount;
    const setRent = (amount: number) =>
      update((draft) => {
        draft.core.recurring.find((bill) => bill.id === "rent")!.amount = amount;
      }, "Saved");

    setRent(20_000);
    expect(totals(getApp(), "2026-12-01")).toEqual([65_000, 47_420, 15_000, 2_580]);
    expect([rentOn("2026-12-01"), rentOn("2027-01-01")]).toEqual([16_000, 20_000]);

    // A second change the same day doesn't rewrite the past either, and nor does removing the bill.
    setRent(22_000);
    expect([rentOn("2026-12-01"), rentOn("2027-01-01")]).toEqual([16_000, 22_000]);
    update((draft) => {
      draft.core.recurring = draft.core.recurring.filter((bill) => bill.id !== "rent");
    }, "Deleted");
    expect([rentOn("2026-12-01"), rentOn("2027-01-01")]).toEqual([16_000, undefined]);

    // A bill due today counts at once.
    update((draft) => {
      draft.core.recurring.push({ id: "new", name: "Water", direction: "out", amount: 500, day: 26, flexibility: "fixed" });
    }, "Saved");
    expect(month(getApp(), "2026-12-01").find((day) => day.date === "2026-12-26")?.items.map((item) => item.name)).toContain("Water");
    vi.unstubAllGlobals();
  });

  it("keeps what was saved on the days before the saving is changed", async () => {
    vi.resetModules();
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
    const { getApp, update } = await import("./store");
    const saved = (first: string) =>
      month(getApp(), first).filter((day) => day.saved > 0).map((day) => [day.date, day.saved]);
    const change = (monthlySaving: number, savingDay: number) =>
      update((draft) => {
        Object.assign(draft.core, { monthlySaving, savingDay });
      }, "Saved");

    change(20_000, 2);
    expect([saved("2026-12-01"), saved("2027-01-01")]).toEqual([[["2026-12-02", 15_000]], [["2027-01-02", 20_000]]]);
    // A second change the same day doesn't rewrite the past either.
    change(10_000, 5);
    expect([saved("2026-12-01"), saved("2027-01-01")]).toEqual([[["2026-12-02", 15_000]], [["2027-01-05", 10_000]]]);
    vi.unstubAllGlobals();
  });

  it("leaves the forecast alone", () => {
    const app = sampleApp("delivery");
    const state = moneyState(app);
    const before = forecast(state);
    calendarMonth("2026-12-01", app, state, names);
    expect(forecast(state)).toEqual(before);
  });
});
