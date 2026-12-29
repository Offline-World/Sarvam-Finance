import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/money/dates";
import { lastKnownDay, moneyState } from "../app/plan";
import { sampleApp } from "../app/store";

const lastOf = (role: "me" | "delivery" | "business", mode: "own" | "sample") => {
  const app = { ...sampleApp(role), mode };
  return [lastKnownDay(app, moneyState(app)), app.core] as const;
};

describe("lastKnownDay", () => {
  it("is a shop's last typed payment, so its salaries aren't called safe all year", () => {
    const [last, core] = lastOf("business", "own");
    expect(last).toBe(core.dated!.map(({ date }) => date).sort().at(-1));
  });
  it("is today once every payment has passed", () => {
    const app = { ...sampleApp("business"), mode: "own" as const };
    const state = moneyState(app);
    state.dated = state.dated!.map((item) => ({ ...item, date: addDays(state.today, -1) }));
    expect(lastKnownDay(app, state)).toBe(state.today);
  });
  it("is nothing for the samples, and for pay and bills that repeat", () => {
    for (const [role, mode] of [["business", "sample"], ["me", "own"], ["delivery", "own"]] as const) expect(lastOf(role, mode)[0]).toBeNull();
  });
});
