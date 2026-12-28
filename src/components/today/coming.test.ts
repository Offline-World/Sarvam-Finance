import { describe, expect, it } from "vitest";
import { sampleStateForRole } from "@/lib/money/samples";
import { SAMPLE_TODAY } from "@/lib/money/sample";
import { comingUp } from "./coming";

const next = (role: "me" | "delivery" | "business", count = 5) =>
  comingUp(sampleStateForRole(role, SAMPLE_TODAY), count).map(({ date, name, direction, amount, held }) =>
    [date, name, direction === "in" ? amount : -amount, ...(held ? ["held"] : [])]);

describe("what happens next", () => {
  it("puts pay, goals and bills in order", () => {
    expect(next("me")).toEqual([
      ["2027-01-01", "Salary", 65_000],
      ["2027-01-02", undefined, -15_000],
      ["2027-01-03", "Rent", -16_000],
      ["2027-01-03", "Money to parents", -8_000],
      ["2027-01-05", "Bike EMI", -4_200],
    ]);
  });
  it("mixes weekly pay with monthly bills", () => {
    expect(next("delivery", 3)).toEqual([
      ["2026-12-28", "Week 1 payout", 5_200],
      ["2027-01-04", "Week 2 payout", 5_200],
      ["2027-01-05", "Room rent", -4_500],
    ]);
  });
  it("keeps money that is held, and says so", () => {
    expect(next("business").at(-1)).toEqual(["2027-01-11", "Order 204", 1_20_000, "held"]);
  });
  it("leaves out what is over, and pays before it is paid on the same day", () => {
    const state = sampleStateForRole("business", SAMPLE_TODAY);
    const on = (id: string, direction: "in" | "out", date: string) => ({ id, name: id, direction, date, amount: 100 });
    const dated = [on("pay", "in", "2027-01-02"), on("bill", "out", "2027-01-02"), on("old", "out", SAMPLE_TODAY)];
    expect(comingUp({ ...state, dated }, 5).map(({ id }) => id)).toEqual(["bill", "pay"]);
    expect(comingUp({ ...state, dated: undefined }, 5)).toEqual([]);
  });
});
