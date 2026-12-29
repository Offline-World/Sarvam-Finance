import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getTools, POST as postTool } from "../app/api/agent/tools/route";
import { POST as postTurn } from "../app/api/agent/turn/route";
import { completeWithSarvam } from "./sarvam";
import { modelCalls, modelSays } from "./fake-model";
import { samplePayslips } from "./payslip";
import { createSampleSnapshot } from "./sample";
import { readMoneyState } from "./state";
import { runTool } from "./tools";
import { SAMPLE_TODAY } from "../lib/money/sample";
import { businessSampleState, deliverySampleState } from "../lib/money/samples";
import { readAnswer } from "../voice/answers";

vi.mock("server-only", () => ({}));
vi.mock("./sarvam", async (load) => ({ ...(await load<typeof import("./sarvam")>()), completeWithSarvam: vi.fn(), rankWithPrism: vi.fn() }));

const emergency = { type: "emergency", amount: 120_000, date: SAMPLE_TODAY };

function direct(tool: string, args: object) {
  return postTool(new Request("http://localhost/api/agent/tools", {
    method: "POST", body: JSON.stringify({ tool, arguments: args }),
  }));
}

function ask(text: string, language = "en", change: object = {}) {
  return postTurn(new Request("http://localhost/api/agent/turn", {
    method: "POST",
    body: JSON.stringify({
      conversationId: "sample", turnId: "test-turn", language, input: { kind: "text", text },
      state: createSampleSnapshot(), sample: true, payslips: samplePayslips(), history: [], ...change,
    }),
  }));
}

beforeEach(() => {
  vi.stubEnv("SARVAM_API_KEY", randomUUID());
  vi.stubEnv("SARVAM_DEMO_LIVE", "1");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(completeWithSarvam).mockReset();
});

describe("people without a monthly salary", () => {
  it.each([
    ["delivery", "earns weekly delivery payouts"], ["business", "runs a small business"], [undefined, "personal salary"],
  ])("tells the model whose money it is: %s", async (role, note) => {
    modelSays("Hello.");
    await (await ask("Hi", "en", { role })).text();
    expect(vi.mocked(completeWithSarvam).mock.calls[0][0].messages[0].content).toContain(note);
  });
  it("tells a rider to wait for the day a purchase is safe", async () => {
    expect(await runTool(deliverySampleState(), "check_purchase", { price: 500 })).toMatchObject({
      status: "ok",
      facts: { options: [
        { kind: "wait", safe: true, recommended: true, firstPaymentDate: "2027-01-12" },
        { kind: "payNow", safe: false, shortfall: { cause: "caused_by_this" } },
      ] },
    });
  });
  it("accepts the full rider plan and finds safe cash and 12-month EMI options", async () => {
    const rider = readMoneyState(deliverySampleState());
    expect(await runTool(rider, "check_purchase", { price: 5_000, emi: { months: 12, perMonth: 500, payToday: 0 } })).toMatchObject({
      status: "ok",
      facts: { options: expect.arrayContaining([
        expect.objectContaining({ kind: "wait", safe: true, firstPaymentDate: expect.any(String) }),
        expect.objectContaining({ kind: "emi", safe: true }),
      ]) },
    });
  });
  it("tells a shop that Friday was already short", async () => {
    expect(await runTool(businessSampleState(), "check_purchase", { price: 8_000 })).toMatchObject({
      status: "ok", facts: { options: [{ kind: "payNow", safe: false, shortfall: { cause: "already_there" } }] },
    });
  });
  it("covers a rider's repair only from what is spare", async () => {
    expect(await runTool(deliverySampleState(), "plan_break", { type: "urgent", amount: 500, date: SAMPLE_TODAY })).toMatchObject({
      status: "ok", facts: { funded: 80, uncovered: 420, balanceFloorSafe: true },
    });
  });
  it("compares a rider's usual week with a slow one", async () => {
    expect(await runTool(deliverySampleState(), "check_slow_week", {})).toMatchObject({
      status: "ok", facts: {
        usualPayout: 5_200, slowPayout: 3_700, extraNeeded: 1_420,
        slowFirstShort: { date: "2027-01-10", left: 0 }, slowTightest: { date: "2027-01-11", left: -420 }, usualTightest: { left: 1_080 },
      },
    });
    expect(await runTool(businessSampleState(), "check_slow_week", {})).toMatchObject({ status: "not_found" });
  });
  it("shows the model which day each payment falls on, for the next two months", async () => {
    modelSays("Hello.");
    await (await ask("Hi", "en", { role: "business", state: { ...createSampleSnapshot(), ...businessSampleState() } })).text();
    const prompt = vi.mocked(completeWithSarvam).mock.calls[0][0].messages[0].content;
    expect(prompt).toContain("Thursday is 2027-01-07, Friday is 2027-01-08, Saturday is 2027-01-09, Sunday is 2027-01-10, Monday is 2027-01-11");
    expect(prompt).toContain('{"id":"payroll","name":"Payroll","direction":"out","date":"2027-01-08","weekday":"Friday"}');
    expect(prompt).toContain('"id":"order-204","name":"Order 204","direction":"in","date":"2027-01-11","weekday":"Monday"');
  });
  it("still asks when no money is coming in at all", async () => {
    const state = { ...deliverySampleState(), dated: [] };
    for (const [tool, args] of [
      ["check_purchase", { price: 500 }], ["plan_break", { type: "treat", amount: 500, date: SAMPLE_TODAY }], ["get_cash_flow", {}],
    ] as const) expect(await runTool(state, tool, args)).toMatchObject({ status: "needs_input", field: "takeHome" });
  });
});

describe("sample tool routes", () => {
  it("publishes only the implemented tools and their input descriptions", async () => {
    const catalog = await getTools().json();
    expect(catalog.tools.map(({ name }: { name: string }) => name)).toEqual([
      "plan_break", "get_cash_flow", "get_goals", "find_savings", "check_purchase", "draft_expense", "search_documents",
      "get_overview", "explain_balance", "what_if", "check_dispatch", "check_slow_week",
    ]);
    expect(catalog.tools[0]).toMatchObject({ description: expect.stringContaining("unplanned"), inputSchema: {
      additionalProperties: false, required: ["type", "amount", "date"],
    } });
  });

  it.each([
    ["get_cash_flow", {}, { safeSpendingToday: 10_240 }],
    ["get_goals", { goalId: "laptop" }, { goals: [expect.objectContaining({ id: "laptop" })] }],
    ["find_savings", {}, { monthlySurplus: 18_208, unassigned: 3208, mostPerMonth: 18_200 }],
    ["check_purchase", { price: 8000 }, { options: expect.arrayContaining([expect.objectContaining({ safe: true, kind: "payNow" })]) }],
    ["draft_expense", { amount: 180, category: "Lunch", date: SAMPLE_TODAY }, { amount: 180, category: "Lunch" }],
  ])("runs %s against the request-local sample", async (tool, args, facts) => {
    const response = await direct(tool, args);
    expect(await response.json()).toMatchObject({ status: "ok", facts });
  });

  it("runs get_cash_flow for Business and Delivery samples without monthly recurring income", async () => {
    const { runTool } = await import("./tools");
    const business = await runTool(businessSampleState(SAMPLE_TODAY), "get_cash_flow", {});
    const delivery = await runTool(deliverySampleState(SAMPLE_TODAY), "get_cash_flow", {});
    expect(business).toMatchObject({ status: "ok", facts: { safeSpendingToday: 0, existingShortfall: { firstBelow: { date: "2027-01-08", amount: 10_000 } } } });
    expect(delivery).toMatchObject({ status: "ok", facts: { existingShortfall: { firstBelow: null } } });
  });

  it("marks one safe purchase option as recommended, and checks a day the person picked", async () => {
    const { facts } = await (await direct("check_purchase", { price: 40_000, payOn: "2027-03-01" })).json();
    expect(facts.options.map(({ recommended }: { recommended: boolean }) => recommended).indexOf(true)).toBe(0);
    expect(facts.options.filter(({ recommended }: { recommended: boolean }) => recommended)).toEqual([expect.objectContaining({ safe: true, kind: "wait", firstPaymentDate: "2027-10-02" })]);
    expect(facts.options).toContainEqual(expect.objectContaining({ kind: "onDate", firstPaymentDate: "2027-03-01" }));
    const past = await direct("check_purchase", { price: 40_000, payOn: "2026-03-01" });
    expect(await past.json()).toMatchObject({ status: "needs_input", field: "payOn" });
  });

  it("runs simultaneous previews without spending another turn's sample money", async () => {
    const replies = await Promise.all([
      direct("plan_break", emergency), direct("plan_break", { ...emergency, amount: 10_000 }),
      direct("plan_break", emergency),
    ]);
    const [first, small, last] = await Promise.all(replies.map((response) => response.json()));
    expect(first).toMatchObject({ status: "ok", facts: { funded: 97_240, uncovered: 22_760, balanceFloorSafe: true } });
    expect(last).toEqual(first);
    expect(small).toMatchObject({ status: "ok", facts: { funded: 10_000, uncovered: 0 } });
  });

  it("rejects protected-fund overrides, future breaks, and unknown tools", async () => {
    const invalid = await direct("plan_break", { ...emergency, allowReserve: true });
    expect(await invalid.json()).toMatchObject({ status: "needs_input" });
    const future = await direct("plan_break", { ...emergency, date: "2026-12-27" });
    expect(await future.json()).toMatchObject({ status: "needs_input", field: "date" });
    const unknown = await direct("constructor", {});
    expect(unknown.status).toBe(404);
  });

  it.each([
    ["Net pay on my November 2026 payslip", 65000],
    ["पिछली सैलरी से कितना TDS कटा?", 5000],
    ["నా EPF ఎంత?", 1800],
  ])("returns the confirmed sample amount with its source for %s", async (query, amount) => {
    const reply = await direct("search_documents", { query });
    expect(await reply.json()).toMatchObject({ status: "ok", facts: { amount, month: "2026-11", title: "Sample Payslip - Nov 2026" } });
  });

  it("does not invent document matches, accept user IDs or assume pending review", async () => {
    for (const query of ["Where is my rental agreement?", "Net salary in August 2025"]) {
      const reply = await direct("search_documents", { query });
      expect(await reply.json()).toMatchObject({ status: "not_found" });
    }
    const bad = await direct("search_documents", { query: "salary", userId: "any" });
    expect(await bad.json()).toMatchObject({ status: "needs_input" });
  });
});

/** The data of the first event of a type. */
async function eventIn(response: Response, type: string) {
  const data = new RegExp(`event: ${type}\\ndata: (.+)`).exec(await response.text())?.[1];
  if (!data) throw new Error(`No ${type} event`);
  return JSON.parse(data);
}

describe("Ask route", () => {
  it("returns a Telugu payslip answer with a signed copy to read aloud", async () => {
    const query = "నా పే స్లిప్‌లో TDS ఎంత?";
    modelCalls(["search_documents", { query, field: "tds" }]);
    modelSays("నవంబర్‌లో మీ TDS ₹5,000.");
    const { text, speech } = await eventIn(await ask(query, "te"), "text");
    expect(text).toBe("నవంబర్‌లో మీ TDS ₹5,000.");
    expect(readAnswer(speech)).toEqual({ answer: text, language: "te" });
  });

  it("keeps real-model requests opt-in", async () => {
    vi.stubEnv("SARVAM_DEMO_LIVE", "");
    const response = await ask("Can I afford this?");
    expect(response.status).toBe(503);
    expect(completeWithSarvam).not.toHaveBeenCalled();
  });

  it("works from the numbers it was sent", async () => {
    modelCalls(["plan_break", emergency]);
    modelSays("You can cover ₹97,240.");
    const card = await eventIn(await ask("Can I cover a ₹1.2 lakh emergency today?"), "card");
    expect(card).toMatchObject({ facts: { funded: 97_240, uncovered: 22_760 }, referenceDate: SAMPLE_TODAY });
    const state = { ...createSampleSnapshot(), reserve: { target: 0, saved: 0 } };
    modelCalls(["plan_break", emergency]);
    modelSays("You can't cover all of it.");
    const without = await eventIn(await ask("And without a reserve?", "en", { state, sample: false }), "card");
    expect(without.facts.uncovered).toBeGreaterThan(22_760);
    expect(without.sample).toBe(false);
  });

  it.each([
    ["no numbers", { state: undefined }],
    ["an impossible date", { state: { ...createSampleSnapshot(), today: "2026-02-30" } }],
    ["a year of 0026", { state: { ...createSampleSnapshot(), today: "0026-12-26" } }],
    ["a future date", { state: { ...createSampleSnapshot(), today: "2027-06-01" } }],
    ["a huge amount", { state: { ...createSampleSnapshot(), balance: 1e15 } }],
    ["too many goals", { state: { ...createSampleSnapshot(), goals: Array.from({ length: 101 }, (_, i) => ({ ...createSampleSnapshot().goals[0], id: `g${i}` })) } }],
    ["a user ID", { userId: "any" }],
    ["too much history", { history: Array.from({ length: 5 }, () => ({ text: "Hi" })) }],
  ])("refuses %s before calling the model", async (_, change) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const response = await ask("How much can I spend?", "en", change);
    expect(response.status).toBe(400);
    expect(completeWithSarvam).not.toHaveBeenCalled();
  });

  it("draws two things that are compared side by side", async () => {
    modelCalls(["check_purchase", { price: 40_000 }], ["check_purchase", { price: 25_000 }]);
    modelSays("The trip is easier on your goals.");
    const card = await eventIn(await ask("A phone for 40000 or a trip for 25000?"), "card");
    expect(card).toMatchObject({ tool: "check_purchase", compared: [{ price: 40_000 }, { price: 25_000 }] });
  });

  it("shows the fixed sentence when the model keeps making up numbers", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    modelCalls(["get_cash_flow", {}]);
    modelSays("You can spend ₹99,999.");
    modelSays("You can spend ₹88,888.");
    expect((await eventIn(await ask("How much can I spend?"), "text")).text).toContain("₹10,240");
  });

  it("says so when the spending limit stops it", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    writeFileSync(process.env.SARVAM_LEDGER!, '{"rupees":74}');
    expect(await eventIn(await ask("How much can I spend?"), "error")).toMatchObject({ code: "budget_reached", canRetry: false });
  });

  it("doesn't claim the limit was reached when the total can't be read", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    writeFileSync(process.env.SARVAM_LEDGER!, "{}");
    expect(await eventIn(await ask("How much can I spend?"), "error")).toMatchObject({ code: "model_unavailable", canRetry: false });
  });
});
