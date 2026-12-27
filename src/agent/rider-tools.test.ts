import { expect, it, vi } from "vitest";
import { sampleStateForRole } from "../lib/money/samples";
import { runTool } from "./tools";

vi.mock("server-only", () => ({}));

const rider = sampleStateForRole("delivery");

it("says an EMI is too long to check instead of calling it unsafe", async () => {
  const check = (months: number) => runTool(rider, "check_purchase", { price: 30_000, emi: { months, perMonth: 1_500, payToday: 0 } });
  expect(await check(36)).toMatchObject({ status: "needs_input", field: "emi.months" });
  expect(await check(24)).toMatchObject({ status: "ok" });
});

it("lists only the next few payouts, and counts the rest", async () => {
  const result = await runTool(rider, "get_overview", {});
  expect(result).toMatchObject({ status: "ok", facts: { laterDatedPaymentsNotListed: 152 } });
  expect(JSON.stringify(result).length).toBeLessThan(4_000);
});

it("doesn't offer the rider money that isn't safe to save", async () => {
  expect(await runTool(rider, "find_savings", {})).toMatchObject({ facts: { mostPerMonth: 0 } });
});

it("adds up a shop's month, dated payments included", async () => {
  const { facts } = (await runTool(sampleStateForRole("business"), "get_overview", {})) as { facts: { monthlyTotals: Record<string, number> } };
  const { income, bills, datedPayments, dailySpending, leftBeforeSaving } = facts.monthlyTotals;
  expect(datedPayments).toBe(10_417);
  expect(income - bills - datedPayments - dailySpending).toBe(leftBeforeSaving);
});
