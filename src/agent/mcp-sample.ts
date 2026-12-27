import "server-only";
import { z } from "zod";
import type { ISODate } from "../lib/money/dates";
import type { ShownRole } from "../lib/money/roles";
import { BUSINESS_PAYROLL_DATE } from "../lib/money/samples/business";

/** Our MCP server, on a hosting project of its own. The Plan page calls it the way an agent would. */
export const MCP_SERVER = "https://pennyflow-mcp.vercel.app/api/mcp";
const LONGEST_WAIT_MS = 8_000;

/** What the server answered, ready to be put into words. */
export interface SampleAnswer {
  tool: string;
  /** How long the server took. */
  ms: number;
  date: ISODate;
  /** The goal reached on the date. Without one, `left` is the money on it. */
  goal?: string;
  left?: number;
}

const day = z.object({ date: z.iso.date(), left: z.number() });
const [goals, slowWeek, dispatch] = [
  z.object({ goals: z.array(z.object({ name: z.string(), reachedOn: z.iso.date() })).min(1) }),
  z.object({ slowTightest: day }),
  z.object({ before: day }),
];

interface Question {
  tool: string;
  args?: Record<string, string>;
  read: (facts: unknown) => Pick<SampleAnswer, "date" | "goal" | "left">;
}

/** One fixed question for each sample, so a visitor can't make this ask anything else. */
const QUESTIONS: Record<ShownRole, Question> = {
  me: {
    tool: "get_goals",
    read: (facts) => {
      const [first] = goals.parse(facts).goals;
      return { goal: first.name, date: first.reachedOn };
    },
  },
  delivery: { tool: "check_slow_week", read: (facts) => day.parse(slowWeek.parse(facts).slowTightest) },
  business: {
    tool: "check_dispatch",
    args: { date: BUSINESS_PAYROLL_DATE },
    read: (facts) => day.parse(dispatch.parse(facts).before),
  },
};

const reply = z.object({ result: z.object({ isError: z.literal(false), structuredContent: z.object({ facts: z.unknown() }) }) });

export async function askSample(plan: ShownRole): Promise<SampleAnswer> {
  const { tool, args, read } = QUESTIONS[plan];
  const started = performance.now();
  const response = await fetch(MCP_SERVER, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "MCP-Protocol-Version": "2025-11-25" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: tool, arguments: { plan, ...args } } }),
    cache: "no-store",
    signal: AbortSignal.timeout(LONGEST_WAIT_MS),
  });
  if (!response.ok) throw new Error(`The MCP server answered ${response.status}`);
  const { facts } = reply.parse(await response.json()).result.structuredContent;
  return { tool, ms: Math.round(performance.now() - started), ...read(facts) };
}
