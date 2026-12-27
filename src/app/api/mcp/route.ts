import { answer, failure, type Reply } from "@/agent/mcp";

/** The MCP endpoint. It is off unless PENNYFLOW_MCP=1, and there is no sign-in: it holds only made-up samples. */

const MAX_BODY_BYTES = 16 * 1024;

function send({ status, body }: Reply): Response {
  return body ? Response.json(body, { status }) : new Response(null, { status });
}

/** The answer for a request that goes no further, or null to carry on. */
function refuse(request: Request): Response | null {
  // Read the request first: it also stops Next.js answering at build time, before the switch is known.
  const origin = request.headers.get("origin");
  if (process.env.PENNYFLOW_MCP !== "1") return new Response(null, { status: 404 });
  // MCP clients that run on a server send no Origin. A web page always does, and none has a reason to call.
  if (origin !== null) {
    console.info("MCP refused: it sent an Origin header");
    return send(failure(403, -32600, "Origin not allowed."));
  }
  return null;
}

/** One line for each request, to see which clients get through. Never what they asked. */
function note(request: Request, message: unknown, reply: Reply) {
  const { method, params } = (message ?? {}) as { method?: unknown; params?: { protocolVersion?: unknown } };
  const version = request.headers.get("mcp-protocol-version") ?? params?.protocolVersion;
  const client = request.headers.get("user-agent");
  const short = (value: unknown) => (typeof value === "string" ? value.slice(0, 60) : null);
  console.info("MCP", JSON.stringify({ method: short(method), version: short(version), client: short(client), status: reply.status }));
}

/** Null when the body is over the limit, whatever Content-Length says. */
async function readBody(request: Request): Promise<string | null> {
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) return null;
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return Buffer.concat(chunks).toString("utf8");
    size += value.length;
    if (size > MAX_BODY_BYTES) {
      void reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
}

export async function POST(request: Request) {
  const refused = refuse(request);
  if (refused) return refused;
  try {
    const text = await readBody(request);
    if (text === null) return send(failure(413, -32600, "Request too large."));
    let message: unknown;
    try {
      message = JSON.parse(text);
    } catch {
      return send(failure(400, -32700, "Parse error: the body isn't JSON."));
    }
    const reply = await answer(message, request.headers);
    note(request, message, reply);
    return send(reply);
  } catch (error) {
    console.error("MCP request failed", error);
    return send(failure(500, -32603, "Internal error."));
  }
}

/** No stream to open and no session to end, so only POST does anything. */
function postOnly(request: Request) {
  return refuse(request) ?? new Response(null, { status: 405, headers: { Allow: "POST" } });
}

export const GET = postOnly;
export const PUT = postOnly;
export const PATCH = postOnly;
export const DELETE = postOnly;
export const OPTIONS = postOnly;
