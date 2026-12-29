import { expect, it, vi } from "vitest";
import { readMoneyState } from "@/agent/state";
import { runTool, toolCatalog } from "@/agent/tools";
import { addDays } from "@/lib/money/dates";
import { sampleCategories } from "@/lib/money/sample";
import { understand } from "../ask/understand";
import { readOwnNumbers } from "./own-numbers";
import { sharedDomain, purchaseCards } from "../ask/options";
import { moneyState } from "./plan";
import { changesBalance, lastDay, sampleApp, type AppState } from "./store";
import { readNumber } from "./ui";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));

const filled = {
  balance: "42,000", minimum: "5000", pay: "₹80,000", payday: "1", saving: "12000", reserve: "30000", reserveTarget: "150000",
  "bill-name-b1": "Rent", "bill-amount-b1": "18000", "bill-day-b1": "5",
  "bill-name-b2": "Gym", "bill-amount-b2": "1200", "bill-day-b2": "", "bill-stop-b2": "on",
  "bill-name-b3": "Phone plan", "bill-amount-b3": "",
  "daily-groceries": "150", "daily-eating-out": "200", "daily-transport": "80", "daily-shopping": "", "daily-other": "50",
  "goal-name-g1": "Bike", "goal-cost-g1": "90000", "goal-saved-g1": "10000", "goal-by-g1": "2027-12-31",
};
const read = (change: Record<string, string> = {}) => {
  const form = new FormData();
  for (const [name, value] of Object.entries({ ...filled, ...change })) form.set(name, value);
  return readOwnNumbers(form, { bills: ["b1", "b2", "b3"], goals: ["g1"] }, { salary: "Salary", other: "Something else" });
};
const own = (change?: Record<string, string>): AppState => {
  const result = read(change);
  if ("error" in result) throw new Error(result.error);
  return { ...sampleApp(), mode: "own", edited: true, entries: [], core: result.core };
};

it("gives named bills, the sample's categories and dated goals", () => {
  const { core } = own();
  expect(core.recurring.map(({ name, amount, day, flexibility }) => [name, amount, day, flexibility])).toEqual([
    ["Salary", 80_000, 1, "fixed"], ["Rent", 18_000, 5, "fixed"], ["Gym", 1_200, 3, "stoppable"],
  ]);
  expect(core.habits.map(({ id }) => id)).toEqual([...sampleCategories.map(({ id }) => id), "other"]);
  expect(core.goals).toEqual([{ id: "g1", name: "Bike", target: 90_000, saved: 10_000, wantedBy: "2027-12-31", share: 100 }]);
});

it("works with every tool, with no database and none of the sample's numbers", async () => {
  const state = readMoneyState(moneyState(own()));
  const inputs: Record<string, object> = {
    plan_break: { type: "emergency", amount: 20_000, date: state.today }, get_cash_flow: {}, get_goals: {}, find_savings: {},
    check_purchase: { price: 30_000 }, draft_expense: { amount: 200, date: state.today, category: "Lunch" },
    get_overview: {}, explain_balance: { month: "2027-02" }, what_if: { oneOff: { direction: "in", amount: 5_000 } },
    check_dispatch: { date: state.today }, check_slow_week: {},
  };
  // The form asks for a monthly salary, so a week can only be compared once there is a payout on a date.
  const payout = { id: "week", name: "Week 1 payout", direction: "in" as const, amount: 5_000, date: addDays(state.today, 2) };
  for (const { name } of toolCatalog.filter((tool) => tool.name !== "search_documents"))
    expect(await runTool(name === "check_slow_week" ? { ...state, dated: [payout] } : state, name, inputs[name]), name).toMatchObject({ status: "ok" });
});

it.each([
  [{ balance: "" }, "errOwnNeeds"], [{ pay: "0" }, "errOwnNeeds"], [{ payday: "32" }, "errDay"], [{ "daily-groceries": "lots" }, "errOwnAmount"],
  [{ "bill-name-b1": "" }, "errBill"], [{ "goal-by-g1": "" }, "errGoalRow"],
])("explains what is wrong with %j", (change, error) => expect(read(change)).toEqual({ error }));

it("lets time move on, and doesn't take an earlier expense out of a newer balance", () => {
  const app = own();
  vi.setSystemTime(new Date("2026-12-29T06:00:00Z"));
  expect(lastDay(app)).toBe("2026-12-29");
  expect(changesBalance(app, "2026-12-25")).toBe(false);
  expect(changesBalance(app, "2026-12-28")).toBe(true);
});

it("reads amounts the way people write them", () => {
  const amounts = { "₹40,000": 40_000, "50k": 50_000, "1.5 lakh": 1_50_000, "2 Lakhs": 2_00_000, "1 crore": 1_00_00_000, "0": 0 };
  for (const [text, amount] of Object.entries(amounts)) expect(readNumber(text), text).toBe(amount);
  for (const text of ["", "lots", "k", "5 kg"]) expect(readNumber(text), text).toBeNaN();
});

it("keeps zero and the minimum on the chart when every option is unsafe", () => {
  const state = { ...moneyState(own()), balance: -5_00_000, minimumBalance: 10_000 };
  const { low, high } = sharedDomain(state, purchaseCards(state, { price: 40_000 }));
  expect(low).toBeLessThan(-1_00_000);
  expect(high).toBeGreaterThanOrEqual(10_000);
});

it("reads questions correctly without AI", () => {
  const ask = (question: string) => understand(question, { today: "2026-12-26", turns: [], mentioned: [] });
  expect(ask("How much TDS was deducted on my November 2026 payslip?")).toEqual({ tool: "document", field: "tds", month: "2026-11" });
  expect(ask("How much tax was deducted?")).toMatchObject({ tool: "document", field: "tds" });
  expect(ask("Refund for 2023-24?")).toEqual({ tool: "document", field: "refund", month: undefined, year: "2023-24" });
  expect(ask("I got a refund of 500 rupees")).not.toMatchObject({ tool: "document" });
  expect(ask("What is my net pay?")).toMatchObject({ field: "net" });
  expect(ask("What is the gross pay on my payslip?")).toMatchObject({ field: "gross" });
  expect(ask("When will I reach my savings goals?")).toEqual({ tool: "goals" });
  for (const question of ["ఈరోజు నేను ఎంత ఖర్చు చేయొచ్చు?", "आज मैं कितना खर्च कर सकता हूँ?"]) expect(ask(question)).toEqual({ tool: "forecast" });
  expect(ask("Can I buy a ₹40,000 phone? EMI is ₹1,000 for 3 months")).toMatchObject({ inputs: { emi: undefined }, wantsEmi: true });
  expect(ask("Can I buy a ₹40,000 phone? The EMI is ₹3,700 for 12 months")).toMatchObject({ inputs: { emi: { months: 12, perMonth: 3_700 } }, wantsEmi: false });
});

it.each([[1, 3, 2], [25, 27, 26], [28, 2, 1], [30, 2, 1], [31, 2, 1]])("puts a bill without a day two days after payday %i", (payday, bill, saving) => {
  const { core } = own({ payday: String(payday) });
  expect([core.recurring.find(({ name }) => name === "Gym")!.day, core.savingDay]).toEqual([bill, saving]);
});
