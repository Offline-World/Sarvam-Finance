import { z } from "zod";
import { SAMPLE_TODAY } from "@/lib/money/sample";
import { createSampleSnapshot } from "../../../../agent/sample";
import { runTool, toolCatalog } from "../../../../agent/tools";

const toolRequest = z.strictObject({
  tool: z.string().max(80),
  arguments: z.record(z.string(), z.unknown()),
});

export function GET() {
  return Response.json({ sampleDate: SAMPLE_TODAY, tools: toolCatalog });
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = toolRequest.safeParse(body);
  if (!parsed.success) {
    return Response.json({ status: "needs_input", message: "Send a tool name and an arguments object." }, { status: 400 });
  }

  const { tool, arguments: args } = parsed.data;
  try {
    const snapshot = createSampleSnapshot();
    const result = await runTool(snapshot, tool, args);
    return Response.json({ ...result, sampleDate: SAMPLE_TODAY, tool }, { status: result.status === "unavailable" ? 404 : 200 });
  } catch (error) {
    console.error("Sample tool failed", { tool, error });
    return Response.json({ status: "unavailable", message: "The sample calculation failed." }, { status: 500 });
  }
}
