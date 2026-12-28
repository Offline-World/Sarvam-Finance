import "server-only";
import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { SarvamAIError, type SarvamAI } from "sarvamai";
import type { ConfirmedPayslip } from "../documents/payslip-figures";
import { formatMoney, loadText, translate } from "../i18n";
import { LANGUAGE_NAMES, type Language } from "../i18n/languages";
import type { Role } from "../lib/money/roles";
import type { MoneyState } from "../lib/money/types";
import { BudgetError, openPurse, priceIncrease, type Purse } from "./live";
import { mentions } from "./day-claims";
import { negativeAmount, unsupportedNumbers } from "./numbers";
import { PROMPT_VERSION, systemPrompt } from "./prompt";
import { completeWithSarvam, rankWithPrism, SarvamInvalidResponseError } from "./sarvam";
import { isToolName, runTool, toolCatalog, type ToolName } from "./tools";

const PRIMARY = "deepseekv4.1-flash-1214";
const BACKUP = "sarvam-105b";
/** Answered model calls in one turn. The last one must answer with what it has. A call that made the turn switch model isn't counted, and that happens once at most. */
const MAX_STEPS = 5;
const MAX_CORRECTIONS = 1;
const MAX_TOOL_CALLS = 6;
const TURN_TIMEOUT_MS = 30_000;
const CALL_TIMEOUT_MS = 10_000;
/** The backup model needs 5 to 7 seconds, so a shorter wait for the main one is quicker and better. */
const MAX_WAIT_MS = 4_000;
const PRISM_TIMEOUT_MS = 1_500;
/** The most one question may cost, in rupees at the introductory prices. Usually it is under ₹0.20. */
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
  /** Whose money it is. "me" if it is missing. */
  role?: Role;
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

const LAST_CALL: Message = { role: "user", content: "[Automatic note, not from the person] No more tools can be called. Answer my question now from the results above, and say plainly if something couldn't be worked out. Don't mention this note." };

const NEW_AMOUNT = "[Automatic check, not from the person] My last message gave a new number, so earlier results don't apply to it. Call the tool that works it out. If no tool fits, answer without any date or amount from earlier answers. Don't mention this check.";

const NO_GOAL_MONEY = "goalId was left out, because the question doesn't name that goal. No goal money was used here. If they meant to use it, say so and ask which goal.";

function contextOf({ context }: Runtime) {
  if (!context) throw new Error("The graph was started without a turn");
  return context;
}

async function think({ messages, model, steps }: State, runtime: Runtime): Promise<Update> {
  const { turn, purse, signal } = contextOf(runtime);
  if (steps >= MAX_STEPS) throw new SarvamInvalidResponseError("The model kept calling tools instead of answering.");
  const backup = model === BACKUP;
  const last = steps === MAX_STEPS - 1;
  try {
    const response = await completeWithSarvam({
      model, tools,
      messages: last ? [...messages, LAST_CALL] : messages,
      tool_choice: last ? "none" : "auto",
      reasoning_effort: backup ? "low" : "none",
      // The backup thinks before it writes, and that counts here too.
      max_tokens: backup ? 3_500 : 900,
      temperature: 0,
    }, { turnId: turn.turnId, step: `think-${steps + 1}`, promptVersion: PROMPT_VERSION, signal, timeoutMs: CALL_TIMEOUT_MS, maxWaitMs: MAX_WAIT_MS, reserve: purse.reserve });
    const { message, finish_reason } = response.choices[0];
    if (finish_reason === "length" || !(message.tool_calls?.length || message.content?.trim())) {
      throw new SarvamInvalidResponseError(`The reply was empty or cut off (${finish_reason})`);
    }
    return { steps: steps + 1, reply: message };
  } catch (error) {
    signal.throwIfAborted();
    // Sarvam counts each model's requests separately, so the other one may still answer.
    if (backup || !canSwitch(error)) throw error;
    return { reply: undefined };
  }
}

/** Prism is quick at sorting, so it gives the backup model a head start on which tools fit. */
async function switchModel(_: State, runtime: Runtime): Promise<Update> {
  const { turn, purse, signal } = contextOf(runtime);
  const language = `Write the whole answer in ${LANGUAGE_NAMES[turn.language]}, without words from another language except names and common terms like EMI.`;
  const criteria = Object.fromEntries(tools.map(({ function: { name, description = "" } }) => [name, description.split(". ")[0]]));
  try {
    const scores = await rankWithPrism(turn.text, criteria, {
      turnId: turn.turnId, step: "rank-tools", promptVersion: PROMPT_VERSION, signal, timeoutMs: PRISM_TIMEOUT_MS, reserve: purse.reserve,
    });
    const best = Object.keys(criteria).filter((name) => scores[name] > 0.1).sort((a, b) => scores[b] - scores[a]).slice(0, 3);
    const hint = best.length ? `Tools that probably fit this question: ${best.join(", ")}. Check them against the full list. ` : "";
    return { model: BACKUP, messages: [{ role: "system", content: hint + language }] };
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof BudgetError) throw error;
    return { model: BACKUP, messages: [{ role: "system", content: language }] };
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

  const minus = calls.some(({ function: { name } }) => name === "check_purchase") ? negativeAmount(turn.text) : null;
  if (minus !== null) {
    await loadText(turn.language);
    return { outcome: { kind: "ask", question: translate(turn.language, "askMinus", { a: formatMoney(minus) }) } };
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
      result = "goalId" in given && !("goalId" in inputs) ? { ...run.result, note: NO_GOAL_MONEY } : run.result;
      if (run.result.status !== "ok") console.warn("A tool couldn't answer", { turnId: turn.turnId, tool: name, inputs: Object.keys(inputs), message: run.result.message });
    }
    results.push({ role: "tool", tool_call_id: id, content: JSON.stringify(result) });
  }
  return { runs: done, messages: [{ role: "assistant", content: reply?.content ?? "", tool_calls: calls }, ...results] };
}

/** Amounts are only shown if a tool or the person gave them. One chance to correct, then the answer isn't used. */
function check({ reply, runs, corrections, steps }: State, runtime: Runtime): Update {
  const { turn } = contextOf(runtime);
  const text = tidy(reply?.content ?? "");
  // A new amount needs a new calculation, so dates and amounts from earlier answers don't count for it.
  const uncalculated = runs.length === 0 && turn.history.length > 0 && unsupportedNumbers(turn.text, [turn.history]).length > 0;
  const madeUp = unsupportedNumbers(text, [turn.text, uncalculated ? [] : turn.history, turn.state.today, runs]);
  // Some replies ask for a detail in words instead of calling ask_user.
  if (runs.length === 0 && /^[^.!?।]+\?$/u.test(text)) return { outcome: { kind: "ask", question: text } };
  if (uncalculated && corrections < MAX_CORRECTIONS && steps < MAX_STEPS) {
    return { corrections: corrections + 1, messages: [{ role: "assistant", content: text }, { role: "user", content: NEW_AMOUNT }] };
  }
  if (madeUp.length === 0 && /\p{L}/u.test(text)) return { outcome: { kind: "answer", text, runs } };
  console.warn("The answer had numbers from nowhere", { turnId: turn.turnId, numbers: madeUp, corrections });
  if (corrections >= MAX_CORRECTIONS || steps >= MAX_STEPS) return { outcome: { kind: "unchecked", runs } };
  return {
    corrections: corrections + 1,
    messages: [
      { role: "assistant", content: text },
      { role: "user", content: `[Automatic check, not from the person] These numbers aren't in any tool result, or belong to another goal or cut: ${madeUp.join(", ")}. Write the whole answer again without them, or call a tool that gives them. Don't mention this check.` },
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
  const startedAt = performance.now();
  try {
    signal.throwIfAborted();
    purse = await openPurse(TURN_BUDGET * priceIncrease());
    const { outcome, runs, steps, model, corrections } = await graph.invoke(
      { model: PRIMARY, steps: 0, corrections: 0, messages: [{ role: "system", content: systemPrompt(turn.state, turn.language, turn.role) }, ...turn.history.flatMap(earlier), { role: "user", content: turn.text }] },
      // Every path through the graph is already bounded by MAX_STEPS. This stops a mistake in the edges.
      { context: { turn, purse, signal }, signal, recursionLimit: MAX_STEPS * 3 + 2 },
    );
    if (!outcome) throw new Error("The graph ended without an answer");
    console.info("Agent turn", { turnId: turn.turnId, kind: outcome.kind, tools: runs.map(({ tool }) => tool), steps, corrections, model, durationMs: Math.round(performance.now() - startedAt) });
    return outcome;
  } catch (error) {
    const cancelled = turn.signal?.aborted === true;
    throw new AgentError(cancelled ? "The turn was cancelled." : "The model couldn't answer.", !cancelled && (signal.aborted || canSwitch(error)), { cause: error });
  } finally {
    purse?.close();
  }
}

/** An earlier tool call is sent as a real one. Described in a sentence, the model copied the sentence instead of calling the tool. */
function earlier({ text, reply, tool }: Earlier, i: number): Message[] {
  const asked: Message = { role: "user", content: text };
  if (!tool) return [asked, { role: "assistant", content: reply || "(No answer)" }];
  const id = `earlier-${i}`;
  return [
    asked,
    { role: "assistant", content: "", tool_calls: [{ id, type: "function", function: { name: tool.name, arguments: JSON.stringify(tool.arguments) } }] },
    { role: "tool", tool_call_id: id, content: JSON.stringify({ status: "ok", message: "The result was shown on a card. Call the tool again for any new number." }) },
    { role: "assistant", content: reply || "The answer is on the card." },
  ];
}

/** Models sometimes link a purchase to a goal nobody mentioned. Goal money is only used when the goal is named. */
function withNamedGoalOnly(inputs: Record<string, unknown>, { text, state, history }: Turn) {
  const { goalId, ...rest } = inputs;
  if (goalId === undefined) return inputs;
  const goal = state.goals.find(({ id }) => id === goalId);
  // One telling word is enough: "my laptop savings" means "New laptop".
  const named = goal && (text.toLowerCase().includes(goal.name.trim().toLowerCase())
    || mentions(text, state.goals.map(({ name }) => name)).some(({ name }) => name === goal.name));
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

const indian = new Intl.NumberFormat("en-IN");

/** The page shows plain text, and models add markdown and write ₹130,000 for ₹1,30,000 out of habit. */
function tidy(text: string): string {
  return text.replace(/(₹\s?)(\d[\d,]*\d)/g, (_, sign: string, digits: string) => sign + indian.format(Number(digits.replaceAll(",", ""))))
    .replace(/\*\*|__|`|^#+ /gm, "").replace(/^\s*[-*•] /gm, "").replace(/\n{2,}/g, "\n").trim();
}

function canSwitch(error: unknown): boolean {
  if (error instanceof SarvamInvalidResponseError || (error instanceof DOMException && error.name === "TimeoutError")) return true;
  return error instanceof SarvamAIError && (error.statusCode === undefined || error.statusCode === 429 || error.statusCode >= 500);
}
