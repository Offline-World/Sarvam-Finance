import { describe, expect, it, vi } from "vitest";
import { runTool } from "../agent/tools";
import { sampleState } from "../lib/money/sample";
import { financeAnswer } from "./financeAnswers";
import { LANGUAGES } from "./languages";

vi.mock("server-only", () => ({}));

const date = "2026-12-26";
const sample = sampleState(date);

describe("localized finance answers", () => {
  it.each([
    ["get_cash_flow", {}, "₹10,240"],
    ["plan_break", { amount: 120000, date, type: "emergency" }, "₹22,760"],
    ["get_goals", { goalId: "laptop" }, "₹12,000"],
    ["find_savings", {}, "₹"],
    ["check_purchase", { price: 8000 }, "₹8,000"],
    ["draft_expense", { amount: 180, category: "Lunch", date }, "₹180"],
  ] as const)("renders %s from the actual tool for every language", async (tool, args, figure) => {
    const result = await runTool(sample, tool, args);
    if (result.status !== "ok") throw new Error(result.message);
    for (const language of LANGUAGES) {
      const answer = financeAnswer(tool, result.facts, language);
      expect(answer).toContain(figure);
      expect(answer).not.toMatch(/undefined|\{\w+\}/);
    }
  });

  it("uses everyday Telugu and preserves the sign and date of a projected dip", () => {
    const cash = { safeSpendingToday: 9780, laterWarning: { date: "2027-02-05", amount: -18560 } };
    const reply = financeAnswer("get_cash_flow", cash, "te");
    expect(reply).toContain("ఈరోజు మీరు ₹9,780 వరకు ఖర్చు చేయొచ్చు.");
    expect(reply).toContain("ఫిబ్రవరి 5");
    expect(reply).toContain("బ్యాలెన్స్");
    expect(reply).toContain("-₹18,560");
  });

  it("reports both funding and the gap even when the minimum balance holds", async () => {
    const result = await runTool(sample, "plan_break", { date, amount: 120_000, type: "emergency" });
    if (result.status !== "ok") throw new Error(result.message);
    const answer = financeAnswer("plan_break", result.facts, "te");
    expect(answer).toContain("₹97,240");
    expect(answer).toContain("ఇంకా ₹22,760 కావాలి.");
  });

  it("treats empty results as valid and keeps category text literal", () => {
    expect(financeAnswer("check_purchase", { options: [] }, "en")).toContain("None of the options");
    expect(financeAnswer("find_savings", { ideas: [] }, "hi")).toContain("कटौती");
    expect(financeAnswer("get_goals", { goals: [] }, "te")).toContain("మీరు");
    expect(financeAnswer("draft_expense", { category: "{amount}", amount: 80, date }, "en")).toContain("{amount}");
  });
});
