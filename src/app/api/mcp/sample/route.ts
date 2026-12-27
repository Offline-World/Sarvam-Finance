import { askSample } from "@/agent/mcp-sample";
import { SHOWN_ROLES, type ShownRole } from "@/lib/money/roles";

const isRole = (value: unknown): value is ShownRole => (SHOWN_ROLES as readonly unknown[]).includes(value);

/** Calls our own MCP server with a fixed question about a sample. No AI, and nothing about the visitor is sent. */
export async function GET(request: Request) {
  const plan = new URL(request.url).searchParams.get("plan");
  if (!isRole(plan)) return Response.json({ code: "unknown_plan" }, { status: 400 });
  try {
    return Response.json(await askSample(plan), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("The MCP server couldn't be reached or understood", error);
    return Response.json({ code: "unavailable" }, { status: 502 });
  }
}
