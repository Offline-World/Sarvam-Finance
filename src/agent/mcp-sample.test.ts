import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "../app/api/mcp/route";
import { GET } from "../app/api/mcp/sample/route";
import { MCP_SERVER } from "./mcp-sample";

vi.mock("server-only", () => ({}));

/** Our own MCP route stands in for the hosted one, so nothing leaves this computer. */
const server = vi.fn((url: string, init: RequestInit) => POST(new Request(url, init)));
const ask = async (plan: string) => {
  const response = await GET(new Request(`http://localhost/api/mcp/sample?plan=${plan}`));
  return { status: response.status, body: await response.json() };
};

beforeEach(() => {
  vi.stubEnv("PENNYFLOW_MCP", "1");
  vi.stubGlobal("fetch", server);
  for (const level of ["info", "error"] as const) vi.spyOn(console, level).mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  server.mockClear();
});

it.each([
  ["me", { tool: "get_goals", goal: "New laptop", date: "2028-06-02" }],
  ["delivery", { tool: "check_slow_week", date: "2027-01-11", left: -420 }],
  ["business", { tool: "check_dispatch", date: "2027-01-08", left: 10_000 }],
])("gets the figure the Plan page shows for %s as things are now", async (plan, answer) => {
  expect(await ask(plan)).toEqual({ status: 200, body: { ...answer, ms: expect.any(Number) } });
  expect(server).toHaveBeenCalledOnce();
  expect(server.mock.calls[0][0]).toBe(MCP_SERVER);
});

it("refuses any other plan without calling the server", async () => {
  expect((await ask("someone")).status).toBe(400);
  expect(server).not.toHaveBeenCalled();
});

it("says so when the server is down, switched off, or answers something else", async () => {
  server.mockRejectedValueOnce(new Error("offline"));
  expect((await ask("me")).status).toBe(502);
  server.mockResolvedValueOnce(Response.json({ jsonrpc: "2.0", id: 1, result: { isError: true } }));
  expect((await ask("me")).status).toBe(502);
  vi.stubEnv("PENNYFLOW_MCP", "");
  expect(await ask("me")).toEqual({ status: 502, body: { code: "unavailable" } });
});
