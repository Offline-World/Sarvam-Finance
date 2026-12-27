import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { modelCalls, modelSays } from "@/agent/fake-model";
import { spendingLimit } from "@/agent/live";
import { completeWithSarvam, rankWithPrism, SarvamInvalidResponseError } from "@/agent/sarvam";
import { POST } from "@/app/api/agent/turn/route";
import { sampleState, SAMPLE_TODAY } from "@/lib/money/sample";
import { moneyState, spendingRoom } from "../app/plan";
import { samplePaper } from "../app/payslip";
import { sampleApp, type AppState, type Paper, type Turn } from "../app/store";
import { askServer, earlierTurn, readEvents } from "./live";

vi.mock("server-only", () => ({}));
vi.mock("@/agent/sarvam", async (load) => ({ ...(await load<typeof import("@/agent/sarvam")>()), completeWithSarvam: vi.fn(), rankWithPrism: vi.fn() }));

/** The model uses one tool, then answers. */
const decide = (tool: string, args: object, answer = "Here is what I found.") => {
  modelCalls([tool, args]);
  modelSays(answer);
};
const ask = (text: string, app: AppState = sampleApp(), before: Turn[] = [], mentions: string[] = []) =>
  askServer({ turnId: "t1", text, app, language: app.language, state: moneyState(app), mentions, before }, new AbortController().signal, () => {});
/** An answer from the server, not a reason there isn't one. */
const answered = async (...question: Parameters<typeof ask>) => {
  const answer = await ask(...question);
  if (typeof answer === "string") throw new Error(`No answer: ${answer}`);
  return answer;
};
const paper = (id: string, fields: Paper["fields"] = {}, month = "2026-11"): Paper => ({
  ...samplePaper(), id, title: `Payslip ${id}`, status: "ready", month, fields: { ...samplePaper().fields, ...fields },
});
const withPapers = (...papers: Paper[]): AppState => ({ ...sampleApp(), papers });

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
  vi.mocked(completeWithSarvam).mockReset();
});

describe("asking the server", () => {
  it("uses the numbers on screen, so Ask and Today agree", async () => {
    const app = sampleApp();
    app.core.balance += 7_000;
    const { free } = spendingRoom(moneyState(app));
    expect(free).not.toBe(spendingRoom(sampleState(SAMPLE_TODAY)).free);
    decide("get_cash_flow", {}, `You can spend ₹${free.toLocaleString("en-IN")} today.`);
    const answer = await answered("How much can I spend?", app);
    expect(answer).toMatchObject({ result: { tool: "forecast" }, reply: { speech: expect.any(String) } });
    expect(answer.reply?.text).toContain(`₹${free.toLocaleString("en-IN")}`);
  });
  it("says which role is asking, so a shop isn't answered like a person", async () => {
    const sent = vi.fn(async (url: string, init: RequestInit) => (url && init ? new Response(null, { status: 503 }) : Response.error()));
    vi.stubGlobal("fetch", sent);
    await ask("How much can I spend?", sampleApp("business", "en"));
    expect(JSON.parse(String(sent.mock.calls[0][1].body))).toMatchObject({ role: "business", sample: true });
  });
  it("drops a goal the model guessed, and keeps one that was named", async () => {
    decide("check_purchase", { price: 60_000, goalId: "laptop" });
    expect((await answered("Can I buy a phone for 60,000?")).result).toEqual({ tool: "purchase", inputs: { price: 60_000 }, wantsEmi: false });
    const goal = sampleState(SAMPLE_TODAY).goals.find(({ id }) => id === "laptop")!;
    decide("check_purchase", { price: 60_000, goalId: "laptop" });
    expect((await answered(`Buy it for 60,000\n(About: ${goal.name})`)).result).toMatchObject({ inputs: { goalId: "laptop" } });
  });
  it("sends the last question with the numbers now on its card", async () => {
    decide("check_purchase", { price: 52_000 });
    const before = { id: "t0", question: "Phone for 60,000?", mentions: [], state: moneyState(sampleApp()), result: { tool: "purchase", inputs: { price: 58_000 }, wantsEmi: false } } satisfies Turn;
    await ask("What if it's 52,000?", sampleApp(), [before]);
    const [, asked, used] = vi.mocked(completeWithSarvam).mock.calls[0][0].messages;
    expect(asked).toEqual({ role: "user", content: "Phone for 60,000?" });
    expect(used).toMatchObject({ tool_calls: [{ function: { name: "check_purchase", arguments: '{"price":58000}' } }] });
    expect(earlierTurn({ ...before, result: { tool: "failed", code: "offline", canRetry: true } })).toEqual([]);
  });
  it("answers from the sample payslip only after it is confirmed", async () => {
    decide("search_documents", { query: "How much TDS?", field: "tds" });
    expect((await answered("How much TDS?")).result).toEqual({ tool: "document", field: "tds" });
    decide("search_documents", { query: "How much TDS?", field: "tds" }, "₹5,000 of TDS was cut.");
    expect(await ask("How much TDS?", withPapers(paper("p1")))).toMatchObject({
      result: { tool: "document", field: "tds", paperId: "p1" }, reply: { text: expect.stringContaining("₹5,000") },
    });
  });
  it("answers from the person's own confirmed numbers, for the month they ask about", async () => {
    const app = withPapers(paper("nov", { hra: "12000" }), paper("oct", { hra: "11000" }, "2026-10"));
    decide("search_documents", { query: "What is my HRA?", field: "hra" }, "Your HRA is ₹12,000.");
    expect(await ask("What is my HRA?", app)).toMatchObject({ result: { paperId: "nov" }, reply: { text: expect.stringContaining("₹12,000") } });
    decide("search_documents", { query: "HRA in October", field: "hra" }, "It was ₹11,000 in October.");
    expect(await ask("HRA in October", app)).toMatchObject({ result: { paperId: "oct" }, reply: { text: expect.stringContaining("₹11,000") } });
    decide("search_documents", { query: "HRA in December", field: "hra" });
    expect((await answered("HRA in December", app)).result).toEqual({ tool: "message" });
  });
  it("never answers from a payslip that is waiting to be checked, or that lacks the figure", async () => {
    decide("search_documents", { query: "What is my HRA?", field: "hra" });
    expect((await answered("What is my HRA?", withPapers({ ...paper("p1"), status: "needs_review" }))).result).toEqual({ tool: "document", field: "hra" });
    decide("search_documents", { query: "What is my HRA?", field: "hra" });
    expect((await answered("What is my HRA?", withPapers(paper("p1", { hra: undefined })))).result).toEqual({ tool: "message" });
  });
  it("turns a lunch into a draft with one of our categories", async () => {
    decide("draft_expense", { amount: 180, category: "Lunch", date: SAMPLE_TODAY });
    expect((await answered("I spent 180 on lunch")).result).toEqual({ tool: "expense", draft: { amount: 180, category: "eating-out", date: SAMPLE_TODAY } });
  });
  it("shows a question back to the person", async () => {
    modelCalls(["ask_user", { question: "What does it cost?" }]);
    expect(await ask("Can I buy a phone?")).toMatchObject({ result: { tool: "message" }, reply: { text: "What does it cost?", asks: true } });
  });
  it("says AI is unavailable when it is switched off, without calling the model", async () => {
    vi.stubEnv("SARVAM_DEMO_LIVE", "");
    expect(await ask("How much can I spend?")).toBe("unavailable");
    expect(completeWithSarvam).not.toHaveBeenCalled();
  });
  it("says the limit was reached, without calling the model", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    writeFileSync(process.env.SARVAM_LEDGER!, JSON.stringify({ rupees: spendingLimit() }));
    expect(await ask("How much can I spend?")).toBe("limitReached");
    expect(completeWithSarvam).not.toHaveBeenCalled();
  });
  it("lets the page read the question itself when both models are busy", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(completeWithSarvam).mockRejectedValue(new SarvamInvalidResponseError("busy"));
    vi.mocked(rankWithPrism).mockRejectedValue(new Error("busy"));
    expect(await ask("How much can I spend?")).toBe("unavailable");
    expect(completeWithSarvam).toHaveBeenCalledTimes(2);
  });
  it("offers to try again when the connection drops or closes early", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    expect((await answered("Hello")).result).toEqual({ tool: "failed", code: "offline", canRetry: true });
    vi.stubGlobal("fetch", async () => new Response('event: text\ndata: {"turnId":"t1","text":"Half"}\n\n'));
    expect((await answered("Hello")).result).toEqual({ tool: "failed", code: "interrupted", canRetry: true });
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
