import { SarvamAIError } from "sarvamai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_TODAY, sampleState } from "../lib/money/sample";
import { modelCalls, modelSays } from "./fake-model";
import { runAgent, type Outcome, type Turn } from "./graph";
import { priceIncrease } from "./live";
import { completeWithSarvam, rankWithPrism } from "./sarvam";

vi.mock("server-only", () => ({}));
vi.mock("./sarvam", async (load) => ({ ...(await load<typeof import("./sarvam")>()), completeWithSarvam: vi.fn(), rankWithPrism: vi.fn() }));

const model = vi.mocked(completeWithSarvam);
const sent = (call: number) => model.mock.calls[call][0];
const ask = (text: string, change: Partial<Turn> = {}) =>
  runAgent({ turnId: "t", text, language: "en", state: sampleState(SAMPLE_TODAY), payslips: [], history: [], ...change });

afterEach(() => {
  model.mockReset();
  vi.mocked(rankWithPrism).mockReset();
  vi.restoreAllMocks();
});

describe("the agent", () => {
  it("reads a tool's result before it answers", async () => {
    modelCalls(["get_overview", {}]);
    modelSays("Your rent is **₹16,000**, paid on the 3rd.");
    expect(await ask("How much is my rent?")).toMatchObject({ kind: "answer", text: "Your rent is ₹16,000, paid on the 3rd.", runs: [{ tool: "get_overview" }] });
    const [assistant, result] = sent(1).messages.slice(-2);
    expect(assistant).toMatchObject({ role: "assistant", tool_calls: [{ id: "call-0" }] });
    expect(result).toMatchObject({ role: "tool", tool_call_id: "call-0", content: expect.stringContaining('"perMonth":16000') });
  });

  it("writes rupees with Indian commas, whatever the model wrote", async () => {
    modelCalls(["get_overview", {}]);
    modelSays("From ₹130,000 and ₹ 1200000.50 to ₹65,000, ₹1,20,000, ₹500 and ₹5, at 100,000 steps.");
    const outcome = await ask("₹130000, ₹1200000.50, ₹120000, ₹500, ₹5, 100000?");
    expect(outcome).toMatchObject({ text: "From ₹1,30,000 and ₹ 12,00,000.50 to ₹65,000, ₹1,20,000, ₹500 and ₹5, at 100,000 steps." });
  });

  it("can use several tools, then another after reading them", async () => {
    modelCalls(["get_goals", { goalId: "laptop" }], ["find_savings", {}]);
    modelCalls(["what_if", { amounts: [{ id: "gym", perMonth: 0 }] }]);
    modelSays("Stopping the gym frees ₹1,500 a month.");
    const outcome = await ask("How can I get my laptop sooner?");
    expect(outcome).toMatchObject({ kind: "answer", runs: [{ tool: "get_goals" }, { tool: "find_savings" }, { tool: "what_if", result: { status: "ok" } }] });
  });

  it.each([
    ["Can I buy an 80,000 laptop using my laptop savings?", true],
    ["Can I buy an 80,000 phone?", false],
  ])("uses a goal's money only when the question names it: %s", async (text, named) => {
    modelCalls(["check_purchase", { price: 80_000, goalId: "laptop" }]);
    modelSays("Here are your options.");
    const { runs } = (await ask(text)) as Extract<Outcome, { kind: "answer" }>;
    expect(runs[0].inputs.goalId).toBe(named ? "laptop" : undefined);
    const told = expect.stringContaining("No goal money was used");
    expect(sent(1).messages.at(-1)?.content).toEqual(named ? expect.not.stringContaining("No goal money was used") : told);
  });

  it("raises the limit for one question with the token prices", async () => {
    vi.useFakeTimers({ now: new Date("2027-01-02T06:00:00Z"), toFake: ["Date"] });
    try {
      expect(priceIncrease()).toBe(2);
      vi.setSystemTime(new Date("2026-12-29T06:00:00Z"));
      expect(priceIncrease()).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("lets the model fix inputs a tool refused", async () => {
    modelCalls(["what_if", { amounts: [{ id: "netflix", perMonth: 0 }] }]);
    modelCalls(["what_if", { amounts: [{ id: "streaming", perMonth: 0 }] }]);
    modelSays("That frees ₹700 a month.");
    expect(await ask("What if I cancel streaming?")).toMatchObject({ kind: "answer" });
    expect(sent(1).messages.at(-1)?.content).toContain("aren't in the plan: netflix");
  });

  it("asks the person when only they know", async () => {
    modelCalls(["ask_user", { question: "What does the laptop cost?" }]);
    expect(await ask("Can I buy a laptop?")).toEqual({ kind: "ask", question: "What does the laptop cost?" });
  });

  it("sends a made-up amount back once, then stops trusting the wording", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    modelCalls(["get_cash_flow", {}]);
    modelSays("You can spend ₹99,999.");
    modelSays("You can spend ₹10,240.");
    expect(await ask("How much can I spend?")).toMatchObject({ kind: "answer", text: "You can spend ₹10,240." });
    expect(sent(2).messages.at(-1)?.content).toContain("₹99999");
    modelCalls(["get_cash_flow", {}]);
    modelSays("You can spend ₹99,999.");
    modelSays("You can spend ₹88,888.");
    expect(await ask("How much can I spend?")).toMatchObject({ kind: "unchecked", runs: [{ tool: "get_cash_flow" }] });
    expect(warn).toHaveBeenCalledTimes(3);
  });

  it("works out a new amount again instead of repeating an earlier date", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const history = [
      { text: "₹40,000 ఫోన్ కొనొచ్చా?", reply: "2 మార్చి 2027 వరకు ఆగండి.", tool: { name: "check_purchase", arguments: { price: 40_000 } } },
      { text: "ల్యాప్‌టాప్ కొనొచ్చా?", reply: "దాని ధర ఎంత?" },
    ];
    modelSays('2 మార్చి 2027 వరకు ఆగండి.\n(Shown on screen: check_purchase with {"price":60000})');
    modelCalls(["check_purchase", { price: 60_000 }]);
    modelSays("₹60,000 ల్యాప్‌టాప్ కోసం ఆగండి.");
    const outcome = await ask("₹60,000", { language: "te", history });
    expect(outcome).toMatchObject({ kind: "answer", text: "₹60,000 ల్యాప్‌టాప్ కోసం ఆగండి.", runs: [{ tool: "check_purchase", inputs: { price: 60_000 } }] });
    expect(JSON.stringify(sent(0).messages)).not.toContain("Shown on screen");
  });

  it("doesn't trust an earlier date for a new amount, even after asking again", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const history = [{ text: "Can I buy a phone for 40000?", reply: "Wait until 2 March 2027." }];
    modelSays("Wait until 2 March 2027.");
    modelSays("Wait until 2 March 2027.");
    expect(await ask("And one for 60000?", { history })).toEqual({ kind: "unchecked", runs: [] });
  });

  it("switches model when Sarvam is busy, with Prism's hint", async () => {
    model.mockRejectedValueOnce(new SarvamAIError({ statusCode: 429 }));
    vi.mocked(rankWithPrism).mockResolvedValueOnce({ get_overview: 0.9, plan_break: 0.02 });
    modelSays("Hello! Ask me about your money.");
    expect(await ask("hi")).toMatchObject({ kind: "answer" });
    expect([sent(0).model, sent(1).model]).toEqual(["deepseekv4.1-flash-1214", "sarvam-105b"]);
    expect(sent(1).messages.at(-1)?.content).toContain("get_overview.");
  });

  it("doesn't try again when the key is refused", async () => {
    model.mockRejectedValueOnce(new SarvamAIError({ statusCode: 403 }));
    await expect(ask("hi")).rejects.toMatchObject({ name: "AgentError", retryable: false });
    expect(model).toHaveBeenCalledOnce();
  });

  it("stops after five calls, and tells the model to answer on the last", async () => {
    for (let i = 0; i < 6; i++) modelCalls(["get_overview", {}]);
    await expect(ask("Loop")).rejects.toMatchObject({ name: "AgentError" });
    expect(model).toHaveBeenCalledTimes(5);
    expect([sent(3).tool_choice, sent(4).tool_choice]).toEqual(["auto", "none"]);
    expect(sent(4).messages.at(-1)?.content).toContain("No more tools");
  });

  it("lets the backup answer when the last call comes back empty", async () => {
    for (let i = 0; i < 4; i++) modelCalls(["get_overview", {}]);
    modelSays("");
    vi.mocked(rankWithPrism).mockResolvedValueOnce({});
    modelSays("Your rent is ₹16,000.");
    expect(await ask("How much is my rent?")).toMatchObject({ kind: "answer", text: "Your rent is ₹16,000." });
    expect(sent(5)).toMatchObject({ model: "sarvam-105b", tool_choice: "none" });
  });

  it("treats a question written as plain text as a question", async () => {
    modelSays("What is the price of the laptop?");
    expect(await ask("Can I buy a laptop?")).toEqual({ kind: "ask", question: "What is the price of the laptop?" });
  });

  it("makes no request for a cancelled turn", async () => {
    await expect(ask("hi", { signal: AbortSignal.abort() })).rejects.toMatchObject({ retryable: false });
    expect(model).not.toHaveBeenCalled();
  });
});
