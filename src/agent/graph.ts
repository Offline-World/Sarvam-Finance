import "server-only";
import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { SarvamAIError, type SarvamAI } from "sarvamai";
import type { ConfirmedPayslip } from "../documents/payslip-figures";
import type { Language } from "../i18n/languages";
import type { MoneyState } from "../lib/money/types";
import { BudgetError, openPurse, type Purse } from "./live";
import { unsupportedNumbers } from "./numbers";
import { PROMPT_VERSION, systemPrompt } from "./prompt";
import { completeWithSarvam, rankWithPrism, SarvamInvalidResponseError } from "./sarvam";
import { isToolName, runTool, toolCatalog, type ToolName } from "./tools";

const PRIMARY = "deepseekv4.1-flash-1214";
const BACKUP = "sarvam-105b";
/** Model calls in one turn. The last one must answer with what it has. */
const MAX_STEPS = 5;
const MAX_CORRECTIONS = 1;
const MAX_TOOL_CALLS = 6;
const TURN_TIMEOUT_MS = 30_000;
const CALL_TIMEOUT_MS = 10_000;
const PRISM_TIMEOUT_MS = 1_500;
/** The most one question may cost, in rupees. Usually it is under ₹0.20. */
const TURN_BUDGET = 2;

type Message = SarvamAI.ChatCompletionRequestMessage;

/** An earlier question and what was answered, with the numbers now on its card. */
export interface Earlier {
  text: string;
  reply?: string;
  tool?: { name: string; arguments: Record<string, unknown> };
}

export interface ToolRun {
  tool: ToolName;
  inputs: Record<string, unknown>;
  result: Awaited<ReturnType<typeof runTool>>;
}

export type Outcome =
  | { kind: "answer"; text: string; runs: ToolRun[] }
  /** The model kept writing numbers that no tool gave, so only its tools can be trusted. */
  | { kind: "unchecked"; runs: ToolRun[] }
  | { kind: "ask"; question: string };

export class AgentError extends Error {
  constructor(message: string, readonly retryable: boolean, options?: ErrorOptions) {
    super(message, options);
    this.name = "AgentError";
  }
}

export interface Turn {
  turnId: string;
  text: string;
  language: Language;
  state: MoneyState;
  payslips: ConfirmedPayslip[];
  history: Earlier[];
  signal?: AbortSignal;
  onCalculating?: () => void;
}

const TurnState = Annotation.Root({
  messages: Annotation<Message[]>({ reducer: (all, more) => [...all, ...more], default: () => [] }),
  runs: Annotation<ToolRun[]>({ reducer: (all, more) => [...all, ...more], default: () => [] }),
  model: Annotation<typeof PRIMARY | typeof BACKUP>,
  steps: Annotation<number>,
  corrections: Annotation<number>,
  /** What the model just asked for or wrote. Undefined after it couldn't be reached. */
  reply: Annotation<SarvamAI.ChatCompletionResponseMessage | undefined>,
  outcome: Annotation<Outcome | undefined>,
});
type State = typeof TurnState.State;
type Update = typeof TurnState.Update;
type Runtime = { context?: { turn: Turn; purse: Purse; signal: AbortSignal } };

const askUser: SarvamAI.ChatCompletionTool = {
  type: "function",
  function: {
    name: "ask_user",
    description: "Ask the person one short question and wait for their reply. Use it only when something that only they know is missing and no sensible assumption works, such as the price of what they want to buy, or the monthly amount of an EMI they mention. Never use it for their income, bills, savings or goals, which the other tools read.",
    parameters: { type: "object", additionalProperties: false, required: ["question"], properties: { question: { type: "string", description: "The question, in the person's language." } } },
  },
};
const tools: SarvamAI.ChatCompletionTool[] = [
  ...toolCatalog.map(({ name, description, inputSchema }) => ({ type: "function" as const, function: { name, description, parameters: inputSchema } })),
  askUser,
];

function contextOf({ context }: Runtime) {
  if (!context) throw new Error("The graph was started without a turn");
  return context;
}

async function think({ messages, model, steps }: State, runtime: Runtime): Promise<Update> {
  const { turn, purse, signal } = contextOf(runtime);
  const backup = model === BACKUP;
  try {
    const response = await completeWithSarvam({
      model, messages, tools,
      tool_choice: steps >= MAX_STEPS - 1 ? "none" : "auto",
      reasoning_effort: backup ? "low" : "none",
      max_tokens: backup ? 2_000 : 900,
      temperature: 0,
    }, { turnId: turn.turnId, step: `think-${steps + 1}`, promptVersion: PROMPT_VERSION, signal, timeoutMs: CALL_TIMEOUT_MS, retry: false, reserve: purse.reserve });
    const { message, finish_reason } = response.choices[0];
    if (finish_reason === "length" || !(message.tool_calls?.length || message.content?.trim())) {
      throw new SarvamInvalidResponseError(`The reply was empty or cut off (${finish_reason})`);
    }
    return { steps: steps + 1, reply: message };
  } catch (error) {
    signal.throwIfAborted();
    // Sarvam counts each model's requests separately, so the other one may still answer.
    if (backup || !canSwitch(error)) throw error;
    return { steps: steps + 1, reply: undefined };
  }
}

/** Prism is quick at sorting, so it gives the backup model a head start on which tools fit. */
async function switchModel(_: State, runtime: Runtime): Promise<Update> {
  const { turn, purse, signal } = contextOf(runtime);
  const criteria = Object.fromEntries(tools.map(({ function: { name, description = "" } }) => [name, description.split(". ")[0]]));
  try {
    const scores = await rankWithPrism(turn.text, criteria, {
      turnId: turn.turnId, step: "rank-tools", promptVersion: PROMPT_VERSION, signal, timeoutMs: PRISM_TIMEOUT_MS, reserve: purse.reserve,
    });
    const best = Object.keys(criteria).filter((name) => scores[name] > 0.1).sort((a, b) => scores[b] - scores[a]).slice(0, 3);
    return { model: BACKUP, messages: best.length ? [{ role: "system", content: `Tools that probably fit this question: ${best.join(", ")}. Check them against the full list.` }] : [] };
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof BudgetError) throw error;
    return { model: BACKUP };
  }
}

async function act({ reply, runs }: State, runtime: Runtime): Promise<Update> {
  const { turn } = contextOf(runtime);
  const calls = reply?.tool_calls ?? [];
  const question = calls.find(({ function: { name } }) => name === "ask_user");
  if (question) {
    const { question: text } = (readJson(question.function.arguments) ?? {}) as { question?: unknown };
    if (typeof text === "string" && text.trim()) return { outcome: { kind: "ask", question: tidy(text) } };
  }

  turn.onCalculating?.();
  const done: ToolRun[] = [];
  const results: Message[] = [];
  for (const { id, function: { name, arguments: json } } of calls) {
    let result: object = { status: "unavailable", message: "There is no tool with this name." };
    const given = readJson(json || "{}");
    if (runs.length + done.length >= MAX_TOOL_CALLS) result = { status: "unavailable", message: "No more tool calls in this turn. Answer with what you have." };
    else if (!given) result = { status: "needs_input", message: "The inputs weren't a JSON object." };
    else if (isToolName(name)) {
      const inputs = name === "check_purchase" ? withNamedGoalOnly(given, turn) : given;
      const run = { tool: name, inputs, result: await runTool(turn.state, name, inputs, turn.payslips) };
      done.push(run);
      result = run.result;
    }
    results.push({ role: "tool", tool_call_id: id, content: JSON.stringify(result) });
  }
  return { runs: done, messages: [{ role: "assistant", content: reply?.content ?? "", tool_calls: calls }, ...results] };
}

/** Amounts are only shown if a tool or the person gave them. One chance to correct, then the answer isn't used. */
function check({ reply, runs, corrections, steps }: State, runtime: Runtime): Update {
  const { turn } = contextOf(runtime);
  const text = tidy(reply?.content ?? "");
  const madeUp = unsupportedNumbers(text, [turn.text, turn.history, turn.state.today, runs]);
  if (madeUp.length === 0 && /\p{L}/u.test(text)) return { outcome: { kind: "answer", text, runs } };
  console.warn("The answer had numbers from nowhere", { turnId: turn.turnId, numbers: madeUp, corrections });
  if (corrections >= MAX_CORRECTIONS || steps >= MAX_STEPS) return { outcome: { kind: "unchecked", runs } };
  return {
    corrections: corrections + 1,
    messages: [
      { role: "assistant", content: text },
      { role: "user", content: `[Automatic check, not from the person] These numbers aren't in any tool result: ${madeUp.join(", ")}. Write the whole answer again without them, or call a tool that gives them. Don't mention this check.` },
    ],
  };
}

const graph = new StateGraph(TurnState, Annotation.Root({ turn: Annotation<Turn>, purse: Annotation<Purse>, signal: Annotation<AbortSignal> }))
  .addNode("think", think)
  .addNode("switch_model", switchModel)
  .addNode("act", act)
  .addNode("check", check)
  .addEdge(START, "think")
  .addConditionalEdges("think", ({ reply }) => (!reply ? "switch_model" : reply.tool_calls?.length ? "act" : "check"), ["switch_model", "act", "check"])
  .addEdge("switch_model", "think")
  .addConditionalEdges("act", ({ outcome }) => (outcome ? END : "think"), ["think", END])
  .addConditionalEdges("check", ({ outcome }) => (outcome ? END : "think"), ["think", END])
  .compile();

/** Answer one question: pick tools, read their results, and write a checked answer. */
export async function runAgent(turn: Turn): Promise<Outcome> {
  const timeout = AbortSignal.timeout(TURN_TIMEOUT_MS);
  const signal = turn.signal ? AbortSignal.any([turn.signal, timeout]) : timeout;
  let purse: Purse | undefined;
  try {
    signal.throwIfAborted();
    purse = await openPurse(TURN_BUDGET);
    const { outcome } = await graph.invoke(
      { model: PRIMARY, steps: 0, corrections: 0, messages: [{ role: "system", content: systemPrompt(turn.state, turn.language) }, ...turn.history.flatMap(earlier), { role: "user", content: turn.text }] },
      // Every path through the graph is already bounded by MAX_STEPS. This stops a mistake in the edges.
      { context: { turn, purse, signal }, signal, recursionLimit: MAX_STEPS * 3 + 2 },
    );
    if (!outcome) throw new Error("The graph ended without an answer");
    return outcome;
  } catch (error) {
    const cancelled = turn.signal?.aborted === true;
    throw new AgentError(cancelled ? "The turn was cancelled." : "The model couldn't answer.", !cancelled && (signal.aborted || canSwitch(error)), { cause: error });
  } finally {
    purse?.close();
  }
}

function earlier({ text, reply, tool }: Earlier): Message[] {
  const used = tool && `(Shown on screen: ${tool.name} with ${JSON.stringify(tool.arguments)})`;
  return [{ role: "user", content: text }, { role: "assistant", content: [reply, used].filter(Boolean).join("\n") || "(No answer)" }];
}

/** Models sometimes link a purchase to a goal nobody mentioned. Goal money is only used when the goal is named. */
function withNamedGoalOnly(inputs: Record<string, unknown>, { text, state, history }: Turn) {
  const { goalId, ...rest } = inputs;
  if (goalId === undefined) return inputs;
  const named = state.goals.some(({ id, name }) => id === goalId && name.trim() && text.toLowerCase().includes(name.trim().toLowerCase()));
  return named || history.at(-1)?.tool?.arguments.goalId === goalId ? inputs : rest;
}

function readJson(text: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

/** The page shows plain text, and models add markdown out of habit. */
function tidy(text: string): string {
  return text.replace(/\*\*|__|`|^#+ /gm, "").replace(/^\s*[-*•] /gm, "").replace(/\n{2,}/g, "\n").trim();
}

function canSwitch(error: unknown): boolean {
  if (error instanceof SarvamInvalidResponseError || (error instanceof DOMException && error.name === "TimeoutError")) return true;
  return error instanceof SarvamAIError && (error.statusCode === undefined || error.statusCode === 429 || error.statusCode >= 500);
}
