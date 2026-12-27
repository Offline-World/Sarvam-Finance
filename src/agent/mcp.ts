import "server-only";
import { z } from "zod";
import { SHOWN_ROLES } from "../lib/money/roles";
import { SAMPLE_TODAY } from "../lib/money/sample";
import { sampleStateForRole } from "../lib/money/samples";
import { MAX_AMOUNT } from "./state";
import { runTool, toolCatalog, type ToolName } from "./tools";

/**
 * The money tools over MCP, on the made-up samples only. Nothing a caller sends can stand in for a plan,
 * nothing is kept, and no AI is called.
 *
 * Two kinds of client are answered: MCP 2026-07-28, where every request names its version, and the
 * earlier versions that open with `initialize`.
 */

const NEWEST = "2026-07-28";
/** For listing and calling tools, the older ones work the same way. Many clients still ask for them. */
const HANDSHAKE_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const VERSIONS = [NEWEST, ...HANDSHAKE_VERSIONS];
const SERVER = { name: "pennyflow-sample", version: "0.1.0" };
const INSTRUCTIONS = `PennyFlow's money calculations on made-up sample plans for India, amounts in rupees. It is nobody's real money, and nothing is ever paid, moved or sent. Today in the samples is ${SAMPLE_TODAY}.`;

/** Named one by one, so a tool added later stays private until someone puts it here. */
const OFFERED: ReadonlySet<string> = new Set<ToolName>([
  "plan_break", "get_cash_flow", "get_goals", "find_savings", "check_purchase",
  "get_overview", "explain_balance", "what_if", "check_dispatch", "check_slow_week",
]);

const PAYMENT_IDS = (sampleStateForRole("business").dated ?? []).map((payment) => payment.id).join(", ");

/** The rider sample has three years of weekly payouts, which the calling model would pay to read on every question. */
const MOST_DATED_PAYMENTS = 8;

const PLAN_SCHEMA = {
  type: "string",
  enum: SHOWN_ROLES,
  description: "Which made-up sample to use: me (a salaried engineer), delivery (a rider paid weekly) or business (a small shop).",
};

const listed = toolCatalog.filter(({ name }) => OFFERED.has(name)).map(({ name, description, inputSchema }) => ({
  name,
  description: [
    `Made-up sample data, not anyone's real money. Read-only: nothing is ever paid, moved or sent. Today in the samples is ${SAMPLE_TODAY}.`,
    description,
    ...(name === "check_dispatch" ? [`The dated payment IDs in the business sample are ${PAYMENT_IDS}.`] : []),
    ...(name === "get_overview" ? [`Lists only the next ${MOST_DATED_PAYMENTS} dated payments: laterDatedPaymentsNotListed counts the rest.`] : []),
  ].join(" "),
  inputSchema: {
    ...inputSchema,
    properties: { plan: PLAN_SCHEMA, ...(inputSchema.properties as object) },
    required: ["plan", ...((inputSchema.required as string[] | undefined) ?? [])],
  },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
}));

/** A cap for the whole server instance, not for each caller: the specification asks for a limit. */
const CALLS_PER_MINUTE = 120;
let counted = { minute: 0, calls: 0 };

function overLimit(): boolean {
  const minute = Math.floor(Date.now() / 60_000);
  if (minute !== counted.minute) counted = { minute, calls: 0 };
  return ++counted.calls > CALLS_PER_MINUTE;
}

export type Reply = { status: number; body?: object };
type Id = string | number | undefined;

export function failure(status: number, code: number, message: string, id?: Id, data?: object): Reply {
  return { status, body: { jsonrpc: "2.0", id, error: { code, message, data } } };
}

const envelope = z.strictObject({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.string().max(200), z.int()]).optional(),
  method: z.string().max(200),
  params: z.record(z.string(), z.unknown()).optional(),
});
const perRequest = z.looseObject({
  "io.modelcontextprotocol/protocolVersion": z.string().max(40),
  "io.modelcontextprotocol/clientCapabilities": z.looseObject({}),
});
const callParams = z.object({ name: z.string().max(80), arguments: z.record(z.string(), z.unknown()).default({}) });
const planArguments = z.looseObject({ plan: z.enum(SHOWN_ROLES) });

function hasHugeNumber(value: unknown): boolean {
  if (typeof value === "number") return Math.abs(value) > MAX_AMOUNT;
  return typeof value === "object" && value !== null && Object.values(value).some(hasHugeNumber);
}

/** A mistake the model can read and put right is a result, not a protocol error. */
function toolError(message: string) {
  return { content: [{ type: "text", text: message }], isError: true };
}

function shortened(facts: object): object {
  if (!("datedPayments" in facts) || !Array.isArray(facts.datedPayments)) return facts;
  const listedPayments = facts.datedPayments.slice(0, MOST_DATED_PAYMENTS);
  return { ...facts, datedPayments: listedPayments, laterDatedPaymentsNotListed: facts.datedPayments.length - listedPayments.length };
}

async function callTool(name: string, args: Record<string, unknown>) {
  const parsed = planArguments.safeParse(args);
  if (!parsed.success) return toolError(`plan: give one of ${SHOWN_ROLES.join(", ")}.`);
  const { plan, ...rest } = parsed.data;
  if (hasHugeNumber(rest)) return toolError(`Numbers can be at most ${MAX_AMOUNT}.`);
  // No payslips: the tool that reads them isn't offered.
  const result = await runTool(sampleStateForRole(plan), name, rest, []);
  if (result.status !== "ok") return toolError(result.message);
  const structuredContent = { plan, sampleDate: SAMPLE_TODAY, note: "Made-up sample. Nothing was paid, moved or sent.", facts: shortened(result.facts) };
  return { content: [{ type: "text", text: JSON.stringify(structuredContent) }], structuredContent, isError: false };
}

/** `Mcp-Name` may arrive Base64-wrapped. */
function decoded(header: string | null): string | null {
  const wrapped = header && /^=\?base64\?(.*)\?=$/.exec(header);
  return wrapped ? Buffer.from(wrapped[1], "base64").toString("utf8") : header;
}

/** What 2026-07-28 asks of every request: its version and abilities in the body, mirrored in headers. */
function refuseNewest(headers: Headers, id: Id, method: string, params: Record<string, unknown>): Reply | null {
  const meta = perRequest.safeParse(params._meta);
  if (!meta.success) return failure(400, -32602, "Invalid params: _meta needs a protocol version and client capabilities.", id);
  const version = meta.data["io.modelcontextprotocol/protocolVersion"];
  const mismatch = headers.get("mcp-protocol-version") !== version ? "MCP-Protocol-Version"
    : headers.get("mcp-method") !== method ? "Mcp-Method"
      : method === "tools/call" && decoded(headers.get("mcp-name")) !== params.name ? "Mcp-Name" : null;
  if (mismatch) return failure(400, -32020, `Header mismatch: ${mismatch} is missing or doesn't match the body.`, id);
  if (version !== NEWEST) return failure(400, -32022, "Unsupported protocol version", id, { supported: VERSIONS, requested: version });
  return null;
}

/** Answers one JSON-RPC message that has already been read and parsed. */
export async function answer(message: unknown, headers: Headers): Promise<Reply> {
  const parsed = envelope.safeParse(message);
  if (!parsed.success) return failure(400, -32600, "Invalid request: send one JSON-RPC 2.0 request or notification.");
  const { id, method, params = {} } = parsed.data;

  const header = headers.get("mcp-protocol-version");
  const meta = params._meta as Record<string, unknown> | undefined;
  const newest = header === NEWEST || meta?.["io.modelcontextprotocol/protocolVersion"] !== undefined;
  if (!newest && method !== "initialize" && header !== null && !HANDSHAKE_VERSIONS.includes(header)) {
    return failure(400, -32022, "Unsupported protocol version", id, { supported: VERSIONS, requested: header.slice(0, 40) });
  }
  // A notification gets no reply, and this server has nothing to do for any of them.
  if (id === undefined) return { status: 202 };
  const refused = newest ? refuseNewest(headers, id, method, params) : null;
  if (refused) return refused;

  const result = (value: object, cache?: boolean): Reply => ({
    status: 200,
    body: {
      jsonrpc: "2.0",
      id,
      result: newest
        ? { resultType: "complete", ...value, ...(cache && { ttlMs: 300_000, cacheScope: "public" }), _meta: { "io.modelcontextprotocol/serverInfo": SERVER } }
        : value,
    },
  });

  if (method === "tools/list") return result({ tools: listed }, true);
  if (method === "tools/call") {
    const call = callParams.safeParse(params);
    if (!call.success) return failure(200, -32602, "Invalid params: send a tool name and an arguments object.", id);
    if (!OFFERED.has(call.data.name)) return failure(200, -32602, "Unknown tool.", id);
    if (overLimit()) return failure(429, 429, "Too many tool calls. Try again in a minute.", id);
    return result(await callTool(call.data.name, call.data.arguments));
  }
  if (newest) {
    if (method === "server/discover") return result({ supportedVersions: VERSIONS, capabilities: { tools: {} }, instructions: INSTRUCTIONS }, true);
    return failure(404, -32601, "Method not found.", id);
  }
  if (method === "ping") return result({});
  if (method === "initialize") {
    const asked = params.protocolVersion;
    return result({
      protocolVersion: typeof asked === "string" && HANDSHAKE_VERSIONS.includes(asked) ? asked : HANDSHAKE_VERSIONS[0],
      capabilities: { tools: {} },
      serverInfo: SERVER,
      instructions: INSTRUCTIONS,
    });
  }
  return failure(200, -32601, "Method not found.", id);
}
