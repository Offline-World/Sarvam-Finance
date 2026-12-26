import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decideTool, type ToolDecision } from "@/agent/decision";
import { POST } from "@/app/api/agent/turn/route";
import { sampleState, SAMPLE_TODAY } from "@/lib/money/sample";
import { moneyState, spendingRoom } from "../app/plan";
import { samplePayslip } from "../app/payslip";
import { sampleApp, type AppState, type Turn } from "../app/store";
import { askServer, previousTurn, readEvents } from "./live";

vi.mock("server-only", () => ({}));
vi.mock("@/agent/decision", async (load) => ({ ...(await load<typeof import("@/agent/decision")>()), decideTool: vi.fn() }));

const decide = (tool: string, args: object) =>
  vi.mocked(decideTool).mockResolvedValueOnce({ kind: "tool", tool, arguments: { ...args } } as ToolDecision);
const ask = (text: string, app: AppState = sampleApp(), previous?: Turn) =>
  askServer({ turnId: "t1", text, app, state: moneyState(app), previous }, new AbortController().signal, () => {});
const withPaper = (fields: Partial<typeof samplePayslip> = {}): AppState => ({
  ...sampleApp(),
  papers: [{ id: "p1", title: "Payslip", sample: true, status: "ready", checked: true, fields: { ...samplePayslip, ...fields } }],
});

// The browser's own request goes to the real route. Only the model's choice is made up.
beforeEach(() => {
  vi.stubEnv("SARVAM_DEMO_LIVE", "1");
  vi.stubEnv("SARVAM_API_KEY", randomUUID());
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => POST(new Request(`http://localhost${url}`, init)));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.mocked(decideTool).mockReset();
});

describe("asking the server", () => {
  it("uses the numbers on screen, so Ask and Today agree", async () => {
    const app = sampleApp();
    app.core.balance += 7_000;
    const { free } = spendingRoom(moneyState(app));
    expect(free).not.toBe(spendingRoom(sampleState(SAMPLE_TODAY)).free);
    decide("get_cash_flow", {});
    const answer = await ask("How much can I spend?", app);
    expect(answer).toMatchObject({ result: { tool: "forecast" }, reply: { speech: expect.any(String) } });
    expect(answer?.reply?.text).toContain(`₹${free.toLocaleString("en-IN")}`);
  });
  it("drops a goal the model guessed, and keeps one that was named", async () => {
    decide("check_purchase", { price: 60_000, goalId: "laptop" });
    expect((await ask("Can I buy a phone for 60,000?"))?.result).toEqual({ tool: "purchase", inputs: { price: 60_000 }, wantsEmi: false });
    const goal = sampleState(SAMPLE_TODAY).goals.find(({ id }) => id === "laptop")!;
    decide("check_purchase", { price: 60_000, goalId: "laptop" });
    expect((await ask(`Buy it for 60,000\n(About: ${goal.name})`))?.result).toMatchObject({ inputs: { goalId: "laptop" } });
  });
  it("sends the last question with the numbers now on its card", async () => {
    decide("check_purchase", { price: 52_000 });
    const before = { id: "t0", question: "Phone for 60,000?", mentions: [], state: moneyState(sampleApp()), result: { tool: "purchase", inputs: { price: 58_000 }, wantsEmi: false } } satisfies Turn;
    await ask("What if it's 52,000?", sampleApp(), before);
    expect(vi.mocked(decideTool).mock.calls[0][0].previous).toEqual({
      text: "Phone for 60,000?",
      reply: { kind: "tool", tool: "check_purchase", arguments: { price: 58_000 } },
    });
    expect(previousTurn({ ...before, result: { tool: "failed", code: "offline", canRetry: true } })).toBeUndefined();
  });
  it("answers from the sample payslip only after it is confirmed", async () => {
    decide("search_documents", { query: "How much TDS?", field: "tds" });
    expect((await ask("How much TDS?"))?.result).toEqual({ tool: "document", field: "tds" });
    decide("search_documents", { query: "How much TDS?", field: "tds" });
    expect(await ask("How much TDS?", withPaper())).toMatchObject({
      result: { tool: "document", field: "tds", paperId: "p1" }, reply: { text: expect.stringContaining("₹5,000") },
    });
  });
  it("never answers with the sample's figure once the person has corrected it", async () => {
    decide("search_documents", { query: "What is my HRA?", field: "hra" });
    const answer = await ask("What is my HRA?", withPaper({ hra: "12000" }));
    expect(answer).toEqual({ result: { tool: "document", field: "hra", paperId: "p1" } });
  });
  it("turns a lunch into a draft with one of our categories", async () => {
    decide("draft_expense", { amount: 180, category: "Lunch", date: SAMPLE_TODAY });
    expect((await ask("I spent 180 on lunch"))?.result).toEqual({ tool: "expense", draft: { amount: 180, category: "eating-out", date: SAMPLE_TODAY } });
  });
  it("shows a question back to the person", async () => {
    vi.mocked(decideTool).mockResolvedValueOnce({ kind: "clarify", message: "What does it cost?" });
    expect(await ask("Can I buy a phone?")).toMatchObject({ result: { tool: "message" }, reply: { text: "What does it cost?", asks: true } });
  });
  it("says AI is unavailable when it is switched off, without calling the model", async () => {
    vi.stubEnv("SARVAM_DEMO_LIVE", "");
    expect(await ask("How much can I spend?")).toBeNull();
    expect(decideTool).not.toHaveBeenCalled();
  });
  it("offers to try again when the connection drops or closes early", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    expect((await ask("Hello"))?.result).toEqual({ tool: "failed", code: "offline", canRetry: true });
    vi.stubGlobal("fetch", async () => new Response('event: text\ndata: {"turnId":"t1","text":"Half"}\n\n'));
    expect((await ask("Hello"))?.result).toEqual({ tool: "failed", code: "interrupted", canRetry: true });
  });
});

it("reads Telugu text split inside a letter, and skips other turns", async () => {
  const event = (turnId: string, text: string) => `event: clarify\ndata: ${JSON.stringify({ turnId, text })}\n\n`;
  const bytes = new TextEncoder().encode(event("old", "పాత") + event("t1", "ఎంత ఖర్చు?"));
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
  const events = [];
  for await (const item of readEvents(body, "t1")) events.push(item);
  expect(events).toEqual([{ type: "clarify", turnId: "t1", text: "ఎంత ఖర్చు?" }]);
});
