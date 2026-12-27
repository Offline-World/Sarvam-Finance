import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, GET, OPTIONS, POST } from "../app/api/mcp/route";
import { sampleStateForRole } from "../lib/money/samples";
import { MAX_AMOUNT } from "./state";
import { runTool } from "./tools";

vi.mock("server-only", () => ({}));
vi.mock("./tools", async (load) => {
  const actual = await load<typeof import("./tools")>();
  return { ...actual, runTool: vi.fn(actual.runTool) };
});

const URL = "http://localhost/api/mcp";
const TOOLS = [
  "plan_break", "get_cash_flow", "get_goals", "find_savings", "check_purchase",
  "get_overview", "explain_balance", "what_if", "check_dispatch", "check_slow_week",
];

function send(body: unknown, headers: Record<string, string> = {}) {
  return POST(new Request(URL, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
}

async function rpc(method: string, params?: object, headers?: Record<string, string>) {
  const response = await send({ jsonrpc: "2.0", id: 1, method, params }, headers);
  return { status: response.status, ...(await response.json()) };
}

async function call(name: string, args: object) {
  return (await rpc("tools/call", { name, arguments: args })).result;
}

/** A request as MCP 2026-07-28 sends it: the version in the body, mirrored in headers. */
function modern(method: string, params: Record<string, unknown> = {}, headers: Record<string, string> = {}, version = "2026-07-28") {
  const _meta = { "io.modelcontextprotocol/protocolVersion": version, "io.modelcontextprotocol/clientCapabilities": {} };
  return rpc(method, { ...params, _meta }, {
    "mcp-protocol-version": version,
    "mcp-method": method,
    ...(typeof params.name === "string" ? { "mcp-name": params.name } : {}),
    ...headers,
  });
}

let minute = 0;
beforeEach(() => {
  vi.stubEnv("PENNYFLOW_MCP", "1");
  // Each test gets its own minute, so one test's calls don't count against another's limit.
  vi.setSystemTime(new Date(Date.now() + ++minute * 60_000));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.mocked(runTool).mockClear();
});

describe("off switch", () => {
  it.each(["", "0", "true"])("answers 404 to everything when PENNYFLOW_MCP is %j", async (value) => {
    vi.stubEnv("PENNYFLOW_MCP", value);
    const posted = await send({ jsonrpc: "2.0", id: 1, method: "tools/list" });
    expect(posted.status).toBe(404);
    expect(await posted.text()).toBe("");
    for (const handler of [GET, DELETE, OPTIONS]) expect(handler(new Request(URL)).status).toBe(404);
  });
});

describe("handshake clients", () => {
  it.each([["2024-11-05", "2024-11-05"], ["2025-03-26", "2025-03-26"], ["2025-06-18", "2025-06-18"], ["2025-11-25", "2025-11-25"], ["1999-01-01", "2025-11-25"]])(
    "initialize asking for %s gets %s", async (asked, given) => {
      expect(await rpc("initialize", { protocolVersion: asked, capabilities: {} })).toMatchObject({
        status: 200, id: 1,
        result: { protocolVersion: given, capabilities: { tools: {} }, serverInfo: { name: "pennyflow-sample" } },
      });
    });

  it("accepts the initialized notification with 202 and no body", async () => {
    const response = await send({ jsonrpc: "2.0", method: "notifications/initialized" }, { "mcp-protocol-version": "2025-11-25" });
    expect(response.status).toBe(202);
    expect(await response.text()).toBe("");
  });

  it("answers ping", async () => {
    expect(await rpc("ping")).toEqual({ status: 200, jsonrpc: "2.0", id: 1, result: {} });
  });
});

describe("tools/list", () => {
  it("offers exactly the read-only tools, each saying the data is made up", async () => {
    const { result } = await rpc("tools/list");
    expect(result.tools.map(({ name }: { name: string }) => name).sort()).toEqual([...TOOLS].sort());
    for (const tool of result.tools) {
      expect(tool.name).toMatch(/^[A-Za-z0-9_.-]{1,128}$/);
      expect(tool.annotations).toEqual({ readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false });
      expect(tool.description).toContain("Made-up sample data");
      expect(tool.description).toContain("nothing is ever paid, moved or sent");
      expect(tool.inputSchema).toMatchObject({ type: "object", additionalProperties: false });
      expect(tool.inputSchema.required[0]).toBe("plan");
      expect(tool.inputSchema.properties.plan.enum).toEqual(["me", "delivery", "business"]);
    }
    const dispatch = result.tools.find(({ name }: { name: string }) => name === "check_dispatch");
    expect(dispatch.description).toContain("advance, payroll, order-204");
    expect(dispatch.inputSchema.required).toEqual(["plan", "date"]);
  });
});

describe("tools/call", () => {
  it("gives the demo's figures, as text and as structured content", async () => {
    const network = vi.fn(() => { throw new Error("no network"); });
    vi.stubGlobal("fetch", network);

    const friday = await call("check_dispatch", { plan: "business", date: "2027-01-08" });
    expect(friday.isError).toBe(false);
    expect(friday.structuredContent).toMatchObject({
      plan: "business", sampleDate: "2026-12-26", facts: { before: { left: 10_000, short: 15_000 } },
    });
    expect(JSON.parse(friday.content[0].text)).toEqual(friday.structuredContent);

    expect((await call("find_savings", { plan: "me" })).structuredContent.facts.mostPerMonth).toBe(18_200);
    expect((await call("check_slow_week", { plan: "delivery" })).structuredContent.facts.slowTightest.left).toBe(-420);
    expect(network).not.toHaveBeenCalled();
  });

  it.each([
    ["plan_break", { plan: "me", type: "emergency", amount: 20_000, date: "2026-12-26" }],
    ["get_cash_flow", { plan: "me" }],
    ["get_goals", { plan: "me" }],
    ["check_purchase", { plan: "me", price: 40_000 }],
    ["get_overview", { plan: "business" }],
    ["explain_balance", { plan: "delivery" }],
    ["what_if", { plan: "me", amounts: [{ id: "gym", perMonth: 0 }] }],
  ])("runs %s", async (name, args) => {
    expect(await call(name, args)).toMatchObject({ isError: false, structuredContent: { plan: args.plan } });
  });

  it("keeps every answer short, and says when dated payments were left out", async () => {
    for (const plan of ["me", "delivery", "business"]) {
      const { facts } = (await call("get_overview", { plan })).structuredContent;
      expect(JSON.stringify(facts).length).toBeLessThan(4_000);
      expect(facts.datedPayments.length).toBeLessThanOrEqual(8);
    }
    const { facts } = (await call("get_overview", { plan: "delivery" })).structuredContent;
    const all = sampleStateForRole("delivery").dated!.map(({ date }) => date).sort();
    expect(facts.datedPayments.map(({ date }: { date: string }) => date)).toEqual(all.slice(0, 8));
    expect(facts.laterDatedPaymentsNotListed).toBe(all.length - 8);
  });

  it("starts from the untouched sample every time", async () => {
    const before = await call("get_overview", { plan: "me" });
    await call("what_if", { plan: "me", amounts: [{ id: "rent", perMonth: 0 }] });
    expect(await call("get_overview", { plan: "me" })).toEqual(before);
  });

  it.each(["draft_expense", "search_documents", "constructor", "no_such_tool"])("won't call %s", async (name) => {
    expect(await rpc("tools/call", { name, arguments: { plan: "me" } })).toMatchObject({
      status: 200, error: { code: -32602, message: "Unknown tool." },
    });
    expect(runTool).not.toHaveBeenCalled();
  });

  it.each([
    ["no plan", "get_overview", {}],
    ["an unknown plan", "get_overview", { plan: "rahul" }],
    ["a balance of the caller's own", "get_cash_flow", { plan: "me", balance: 500 }],
    ["a plan of the caller's own", "get_overview", { plan: "me", state: { balance: 500 } }],
    ["a date that doesn't exist", "explain_balance", { plan: "me", date: "2027-02-30" }],
    ["an ID that isn't in the sample", "what_if", { plan: "me", amounts: [{ id: "yacht", perMonth: 1 }] }],
    ["an amount over the limit", "check_purchase", { plan: "me", price: 1e300 }],
    ["a nested amount over the limit", "what_if", { plan: "me", newBill: { amount: MAX_AMOUNT * 10 } }],
  ])("returns a tool error for %s", async (_, name, args) => {
    const result = await call(name, args);
    expect(result).toMatchObject({ isError: true, content: [{ type: "text" }] });
    expect(result.structuredContent).toBeUndefined();
  });

  it("still answers at the largest amount allowed", async () => {
    for (const [name, args] of [
      ["check_purchase", { price: MAX_AMOUNT }],
      ["plan_break", { type: "emergency", amount: MAX_AMOUNT, date: "2026-12-26" }],
      ["what_if", { monthlySaving: MAX_AMOUNT }],
    ] as const) expect((await call(name, { plan: "me", ...args })).isError).toBe(false);
  });

  it.each([{}, { name: 7 }, { name: "get_overview", arguments: [1] }])("refuses the malformed call %j", async (params) => {
    expect(await rpc("tools/call", params)).toMatchObject({ error: { code: -32602 } });
  });

  it("says nothing about what went wrong inside", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(runTool).mockRejectedValueOnce(new Error("secret path /var/task/tools.ts"));
    const reply = await rpc("tools/call", { name: "get_overview", arguments: { plan: "me" } });
    expect(reply).toEqual({ status: 500, jsonrpc: "2.0", error: { code: -32603, message: "Internal error." } });
  });

  it("stops after 120 calls in a minute", async () => {
    for (let i = 0; i < 120; i++) await call("get_overview", { plan: "nobody" });
    expect(await rpc("tools/call", { name: "get_overview", arguments: { plan: "me" } })).toMatchObject({ status: 429 });
    vi.setSystemTime(new Date(Date.now() + 60_000));
    expect((await call("get_overview", { plan: "me" })).isError).toBe(false);
    minute++;
  });
});

describe("requests that are refused", () => {
  it.each([
    ["text that isn't JSON", "{not json", -32700],
    ["a batch", [{ jsonrpc: "2.0", id: 1, method: "ping" }], -32600],
    ["another JSON-RPC version", { jsonrpc: "1.0", id: 1, method: "ping" }, -32600],
    ["a null ID", { jsonrpc: "2.0", id: null, method: "ping" }, -32600],
    ["no method", { jsonrpc: "2.0", id: 1, result: {} }, -32600],
    ["an extra field", { jsonrpc: "2.0", id: 1, method: "ping", token: "x" }, -32600],
  ])("refuses %s", async (_, body, code) => {
    const response = await send(body);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ jsonrpc: "2.0", error: { code } });
  });

  it("says when a method isn't there", async () => {
    expect(await rpc("resources/list")).toMatchObject({ status: 200, id: 1, error: { code: -32601 } });
  });

  it("refuses a protocol version it doesn't speak", async () => {
    expect(await rpc("tools/list", {}, { "mcp-protocol-version": "2024-01-01" })).toMatchObject({
      status: 400, error: { code: -32022, data: { supported: ["2026-07-28", "2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"] } },
    });
  });

  it("lists the tools for a client that speaks an older version", async () => {
    const { status, result } = await rpc("tools/list", {}, { "mcp-protocol-version": "2025-03-26" });
    expect(status).toBe(200);
    expect(result.tools).toHaveLength(TOOLS.length);
  });

  it("logs the client and the method, never what was asked", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    await call("get_overview", { plan: "delivery" });
    expect(log).toHaveBeenCalledOnce();
    const line = log.mock.calls[0].join(" ");
    expect(line).toContain("tools/call");
    expect(line).not.toContain("delivery");
    log.mockRestore();
  });

  it("refuses any web page's Origin, on every method", async () => {
    for (const origin of ["https://evil.example", "http://localhost", "null"]) {
      expect((await send({ jsonrpc: "2.0", id: 1, method: "ping" }, { origin })).status).toBe(403);
      expect(GET(new Request(URL, { headers: { origin } })).status).toBe(403);
    }
  });

  it("answers 405 to GET and DELETE", () => {
    for (const handler of [GET, DELETE]) {
      const response = handler(new Request(URL));
      expect(response.status).toBe(405);
      expect(response.headers.get("allow")).toBe("POST");
    }
  });

  it("refuses a body over 16 KB, with or without a Content-Length", async () => {
    const large = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping", params: { pad: "x".repeat(17_000) } });
    expect((await send(large)).status).toBe(413);
    expect((await send(large, { "content-length": "10" })).status).toBe(413);
    expect((await send("{}", { "content-length": "1000000" })).status).toBe(413);
  });
});

describe("2026-07-28 clients", () => {
  it("answers server/discover", async () => {
    expect(await modern("server/discover")).toMatchObject({
      status: 200,
      result: { resultType: "complete", supportedVersions: ["2026-07-28", "2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"], capabilities: { tools: {} } },
    });
  });

  it("lists and calls tools", async () => {
    const listed = await modern("tools/list");
    expect(listed.result).toMatchObject({ resultType: "complete", ttlMs: 300_000, cacheScope: "public" });
    expect(listed.result.tools).toHaveLength(TOOLS.length);
    const params = { name: "check_slow_week", arguments: { plan: "delivery" } };
    expect((await modern("tools/call", params)).result).toMatchObject({ resultType: "complete", isError: false });
    const wrapped = { "mcp-name": `=?base64?${Buffer.from(params.name).toString("base64")}?=` };
    expect((await modern("tools/call", params, wrapped)).status).toBe(200);
  });

  it.each([
    ["mcp-protocol-version", "2025-11-25"], ["mcp-method", "tools/list"], ["mcp-name", "get_goals"],
  ])("refuses a %s header that disagrees with the body", async (header, value) => {
    const params = { name: "get_overview", arguments: { plan: "me" } };
    expect(await modern("tools/call", params, { [header]: value })).toMatchObject({ status: 400, error: { code: -32020 } });
    expect(runTool).not.toHaveBeenCalled();
  });

  it("needs the version and abilities in every request", async () => {
    expect(await rpc("tools/list", {}, { "mcp-protocol-version": "2026-07-28", "mcp-method": "tools/list" }))
      .toMatchObject({ status: 400, error: { code: -32602 } });
  });

  it("names the versions it speaks when asked for another", async () => {
    expect(await modern("tools/list", {}, {}, "2027-01-01")).toMatchObject({
      status: 400, error: { code: -32022, data: { requested: "2027-01-01" } },
    });
  });

  it("answers 404 to methods that version no longer has", async () => {
    for (const method of ["ping", "initialize"]) {
      expect(await modern(method)).toMatchObject({ status: 404, error: { code: -32601 } });
    }
  });
});
