import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as postTurn } from "../app/api/agent/turn/route";
import { toCard } from "../components/ask/live";
import { dispatchCopy } from "../i18n/dispatchAnswers";
import { dispatchCheck } from "../lib/money/dispatch-check";
import { financeAnswer } from "../i18n/financeAnswers";
import { LANGUAGES } from "../i18n/languages";
import { BUSINESS_ADVANCE_DATE, BUSINESS_ORDER_DATE, BUSINESS_PAYROLL_DATE, businessSampleState } from "../lib/money/samples";
import { modelCalls, modelSays } from "./fake-model";
import { completeWithSarvam } from "./sarvam";
import { runTool, type FinanceFacts } from "./tools";

vi.mock("server-only", () => ({}));
vi.mock("./sarvam", async (load) => ({ ...(await load<typeof import("./sarvam")>()), completeWithSarvam: vi.fn(), rankWithPrism: vi.fn() }));

const shop = businessSampleState();
const friday = BUSINESS_PAYROLL_DATE;
const buyerPays = (date: string) => ({ date: friday, changes: [{ id: "order-204", date, released: true }] });

async function facts(args: object, state = shop) {
  const result = await runTool(state, "check_dispatch", args);
  if (result.status !== "ok") throw new Error(result.message);
  return result.facts as FinanceFacts<"check_dispatch">;
}

describe("check_dispatch", () => {
  it("says Friday leaves ₹10,000, which is ₹15,000 below the minimum", async () => {
    expect(await facts({ date: friday })).toMatchObject({
      before: { date: friday, left: 10_000, short: 15_000 }, after: null, shortEarlier: null, changedDays: [],
      held: [{ id: "order-204", name: "Order 204", amount: 1_20_000 }],
    });
  });

  it("isn't helped by a buyer who pays on Monday, and Monday ends at ₹1,30,000", async () => {
    expect(await facts(buyerPays(BUSINESS_ORDER_DATE))).toMatchObject({
      after: { left: 10_000, short: 15_000 }, changedDays: [{ date: BUSINESS_ORDER_DATE, endBalance: 1_30_000 }],
    });
  });

  it("leaves ₹1,30,000 on Friday when the buyer pays Thursday", async () => {
    expect(await facts(buyerPays(BUSINESS_ADVANCE_DATE))).toMatchObject({ after: { left: 1_30_000, short: 0 } });
  });

  it("finds ₹25,000 as the most to pay the supplier", async () => {
    // Staff pay is never offered as something to lower.
    const { mostToPayIfOnlyOneIsLowered, payInFull } = await facts({ date: friday });
    expect(payInFull).toEqual(["Payroll"]);
    expect(mostToPayIfOnlyOneIsLowered).toEqual([
      { id: "advance", name: "Supplier advance", planned: 40_000, amount: 25_000, whilePayingInFull: [{ name: "Payroll", amount: 85_000 }] },
    ]);
    // Trying a smaller advance doesn't lower what could be paid.
    // Thursday alone has room for all of it, but then Friday's payroll would be short.
    expect(await facts({ date: BUSINESS_ADVANCE_DATE })).toMatchObject({
      before: { short: 0 }, mostToPayIfOnlyOneIsLowered: [{ id: "advance", planned: 40_000, amount: 25_000 }], mostToPayKeepsThrough: friday,
    });
    expect((await facts({ date: friday, changes: [{ id: "advance", amount: 10_000 }] })).mostToPayIfOnlyOneIsLowered[0].amount).toBe(25_000);
  });

  it("doesn't hide a short day before the one asked about", async () => {
    expect(await facts({ date: BUSINESS_ORDER_DATE })).toMatchObject({ shortEarlier: { date: friday, left: 10_000, short: 15_000 } });
  });

  it.each([
    ["an unknown ID", { date: friday, changes: [{ id: "nobody", released: true }] }, "not_found", "changes"],
    ["an empty change", { date: friday, changes: [{ id: "advance" }] }, "needs_input", "changes"],
    ["a past day", { date: "2026-12-25" }, "needs_input", "date"],
    ["a day beyond the forecast", { date: "2028-01-01" }, "needs_input", "date"],
    ["a payment moved to the past", buyerPays("2026-12-25"), "needs_input", "changes"],
    ["a payment moved to today", buyerPays(shop.today), "needs_input", "changes"],
    ["a payment moved beyond the forecast", buyerPays("2028-01-01"), "needs_input", "changes"],
    ["a weekday name", { date: "Friday" }, "needs_input", "date"],
    ["six changes", { date: friday, changes: Array(6).fill({ id: "advance", amount: 1 }) }, "needs_input", "changes"],
  ])("refuses %s", async (_, args, status, field) => {
    expect(await runTool(shop, "check_dispatch", args)).toMatchObject({ status, field });
  });

  it("has a fixed sentence with the same numbers in every language", async () => {
    const result = await facts(buyerPays(BUSINESS_ORDER_DATE));
    for (const language of LANGUAGES) {
      const answer = financeAnswer("check_dispatch", result, language);
      for (const figure of ["₹10,000", "₹15,000", "₹1,30,000", "₹25,000"]) expect(answer).toContain(figure);
      expect(answer).not.toMatch(/undefined|\{\w+\}/);
    }
    expect(financeAnswer("check_dispatch", await facts(buyerPays(BUSINESS_ADVANCE_DATE)), "en"))
      .toBe("With that change: On 8 January 2027 you’d have ₹1,30,000 left. That keeps your minimum balance.");
  });
});

describe("payments that could be lowered", () => {
  it("says staff are paid in full, and only the supplier is asked to wait, in every language", async () => {
    const check = await facts({ date: friday });
    for (const language of LANGUAGES) {
      const { inFull, atMost, restLater } = dispatchCopy[language];
      const answer = financeAnswer("check_dispatch", check, language);
      expect(answer.endsWith(`${inFull.replace("{name}", "Payroll")} ${atMost.replace("{name}", "Supplier advance").replace("{amount}", "₹25,000")} ${restLater}`)).toBe(true);
      expect(answer).not.toContain("70,000");
    }
    expect(financeAnswer("check_dispatch", check, "en")).toBe(
      "On 8 January 2027 you’d have ₹10,000 left. That’s ₹15,000 below your minimum. Pay Payroll in full. To keep your minimum by changing only Supplier advance, pay at most ₹25,000. Ask if the rest can wait.");
  });

  it("are said as one or the other when neither is staff pay", async () => {
    const rent = { id: "rent", name: "Shop rent", direction: "out", amount: 30_000, date: friday } as const;
    const check = dispatchCheck({ ...shop, balance: shop.balance + 30_000, dated: [...shop.dated!, rent] }, { date: friday });
    if (check.status !== "ok") throw new Error(check.message);
    expect(financeAnswer("check_dispatch", check.facts, "en")).toMatch(
      /Pay Payroll in full\. .*only Supplier advance, pay at most ₹25,000\. Or change only Shop rent instead, and pay at most ₹15,000\. Ask if the rest can wait\.$/);
  });
});

describe("check_dispatch in Ask", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.mocked(completeWithSarvam).mockReset();
  });

  it("sends the card and falls back to the fixed sentence, which the page shows as written", async () => {
    vi.stubEnv("SARVAM_API_KEY", randomUUID());
    vi.stubEnv("SARVAM_DEMO_LIVE", "1");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    modelCalls(["get_overview", {}], ["check_dispatch", { date: friday }]);
    modelSays("You will have ₹99,999.");
    modelSays("You will have ₹88,888.");
    const response = await postTurn(new Request("http://localhost/api/agent/turn", {
      method: "POST",
      body: JSON.stringify({
        conversationId: "shop", turnId: "shop-turn", language: "en", role: "business",
        input: { kind: "text", text: "Can I pay everyone Friday?" }, state: shop, sample: true, payslips: [], history: [],
      }),
    }));
    const body = await response.text();
    const card = JSON.parse(/event: card\ndata: (.+)/.exec(body)![1]);
    expect(card).toMatchObject({ tool: "check_dispatch", facts: { before: { left: 10_000, short: 15_000 } } });
    expect(body).toContain("₹15,000 below your minimum");
    expect(toCard(card, "Can I pay everyone Friday?")).toMatchObject({ tool: "message" });
  });
});
