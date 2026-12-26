import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as getTools, POST as postTool } from "../app/api/agent/tools/route";
import { POST as postTurn } from "../app/api/agent/turn/route";
import { decideTool } from "./decision";
import { demoDate } from "./sample";
import { loadAnswer } from "../voice/answers";

vi.mock("server-only", () => ({}));
vi.mock("./decision", async (load) => {
  const actual = await load<typeof import("./decision")>();
  return { ...actual, decideTool: vi.fn() };
});

const emergency = { type: "emergency", amount: 120_000, date: demoDate };

function direct(tool: string, args: object) {
  return postTool(new Request("http://localhost/api/agent/tools", {
    method: "POST", body: JSON.stringify({ tool, arguments: args }),
  }));
}

function ask(text: string, language = "en") {
  return postTurn(new Request("http://localhost/api/agent/turn", {
    method: "POST",
    body: JSON.stringify({ conversationId: "sample", turnId: "test-turn", language, input: { kind: "text", text } }),
  }));
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("sample tool routes", () => {
  it("publishes only the implemented tools and their input descriptions", async () => {
    const catalog = await getTools().json();
    expect(catalog.tools.map(({ name }: { name: string }) => name)).toEqual([
      "plan_break", "get_cash_flow", "get_goals", "find_savings", "check_purchase", "draft_expense", "search_documents",
    ]);
    expect(catalog.tools[0]).toMatchObject({ description: expect.stringContaining("unplanned"), inputSchema: {
      additionalProperties: false, required: ["type", "amount", "date"],
    } });
  });

  it.each([
    ["get_cash_flow", {}, { safeSpendingToday: 10_240 }],
    ["get_goals", { goalId: "laptop" }, { goals: [expect.objectContaining({ id: "laptop" })] }],
    ["find_savings", {}, { monthlySurplus: 18_208, unassigned: 3208 }],
    ["check_purchase", { price: 8000 }, { options: expect.arrayContaining([expect.objectContaining({ safe: true, kind: "payNow" })]) }],
    ["draft_expense", { amount: 180, category: "Lunch", date: demoDate }, { amount: 180, category: "Lunch" }],
  ])("runs %s against the request-local sample", async (tool, args, facts) => {
    const response = await direct(tool, args);
    expect(await response.json()).toMatchObject({ status: "ok", facts });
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
    expect(await reply.json()).toMatchObject({ status: "ok", facts: { amount, page: 1, title: "Sample Payslip - Nov 2026" } });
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

describe("sample Ask route", () => {
  it("returns a Telugu payslip answer and scopes speech playback to this session", async () => {
    vi.stubEnv("SARVAM_DEMO_LIVE", "1");
    const query = "నా పే స్లిప్‌లో TDS ఎంత?";
    vi.mocked(decideTool).mockResolvedValueOnce({ kind: "tool", tool: "search_documents", arguments: { query, field: "tds" } });
    const response = await ask(query, "te");
    const events = await response.text();
    expect(events).toContain("event: text");
    expect(events).toContain("మీ పే స్లిప్‌లో TDS ₹5,000");
    const session = response.headers.get("set-cookie")?.split(";")[0].split("=")[1];
    expect(await loadAnswer("test-turn", session)).toMatchObject({ language: "te", answer: expect.stringContaining("₹5,000") });
    expect(await loadAnswer("test-turn", crypto.randomUUID())).toBeNull();
  });

  it("keeps real-model requests opt-in", async () => {
    vi.stubEnv("SARVAM_DEMO_LIVE", "");
    const response = await ask("Can I afford this?");
    expect(response.status).toBe(503);
    expect(decideTool).not.toHaveBeenCalled();
  });

  it("returns facts from the start date with a recalculation notice after midnight", async () => {
    vi.stubEnv("SARVAM_DEMO_LIVE", "1");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-26T18:29:00Z"));
    vi.mocked(decideTool).mockImplementationOnce(async ({ referenceDate }) => {
      expect(referenceDate).toBe(demoDate);
      vi.setSystemTime(new Date("2026-12-26T18:31:00Z"));
      return { kind: "tool", tool: "plan_break", arguments: emergency };
    });
    const response = await ask("Can I cover a ₹1.2 lakh emergency today?");
    const events = await response.text();
    expect(events).toContain("event: card");
    expect(events).toContain('"funded":97240');
    expect(events).toContain('"uncovered":22760');
    expect(events).toContain('"referenceDate":"2026-12-26"');
    expect(events).toContain('"currentDate":"2026-12-27"');
    expect(events).toContain("event: done");
  });
});
