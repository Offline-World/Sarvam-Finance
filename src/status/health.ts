import "server-only";
import type { Check } from "./shared";

const MCP_URL = "https://pennyflow-mcp.vercel.app/api/mcp";
const TIMEOUT_MS = 3_000;
const CHECK_EVERY_MS = 60_000;

/** Run a check and time it. A failure is a result to show, not an error to throw. */
export async function timed(run: () => Promise<string>): Promise<Check> {
  const at = Date.now();
  const startedAt = performance.now();
  const done = (ok: boolean, detail: string): Check => ({ ok, detail, at, ms: Math.round(performance.now() - startedAt) });
  try {
    return done(true, await run());
  } catch (error) {
    console.warn("A health check failed", error);
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    return done(false, timedOut ? "It took too long to answer." : "It didn't answer properly. The server log has the reason.");
  }
}

let last: { at: number; check: Promise<Check> } | undefined;

/** Lists the tools, which costs nothing. Each server asks at most once a minute, however often the page refreshes. */
export function checkMcp(): Promise<Check> {
  if (!last || Date.now() - last.at >= CHECK_EVERY_MS) last = { at: Date.now(), check: timed(listTools) };
  return last.check;
}

async function listTools(): Promise<string> {
  const response = await fetch(MCP_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`The MCP server answered ${response.status}`);
  const { result } = (await response.json()) as { result?: { tools?: unknown } };
  if (!Array.isArray(result?.tools) || result.tools.length === 0) throw new Error("The MCP server listed no tools");
  return `It lists ${result.tools.length} tools.`;
}
