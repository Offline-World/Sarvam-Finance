import type { TurnEvent } from "@/agent/events";
import type { ToolDecision } from "@/agent/decision";
import { sampleCategories } from "@/lib/money/sample";
import type { MoneyState } from "@/lib/money/types";
import { agentKnowsPaper, confirmedPaper, paperField } from "../app/payslip";
import type { AppState, Turn } from "../app/store";
import { normalise, readExpense, type ExpenseDraft, type Failure, type Reply, type Understood } from "./understand";

export const MAX_QUESTION = 1_500;

export type Stage = Extract<TurnEvent, { type: "status" }>["stage"];
type CardEvent = Extract<TurnEvent, { type: "card" | "confirm" }>;
type Answer = Pick<Turn, "result" | "reply">;

interface Question {
  turnId: string;
  /** The question, with the names of anything attached to it. */
  text: string;
  app: AppState;
  state: MoneyState;
  previous?: Turn;
}

const failed = (code: Failure, canRetry: boolean): Answer => ({ result: { tool: "failed", code, canRetry } });

/** Ask the server. Null means AI isn't available, so the caller can read the question another way. */
export async function askServer(question: Question, signal: AbortSignal, onStage: (stage: Stage) => void): Promise<Answer | null> {
  const { turnId, text, app, state, previous } = question;
  if (text.length > MAX_QUESTION) return failed("tooLong", false);
  const response = await fetch("/api/agent/turn", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify({
      conversationId: app.turns[0]?.id ?? turnId,
      turnId,
      language: app.language,
      input: { kind: "text", text },
      state,
      sample: app.mode === "sample",
      samplePayslip: agentKnowsPaper(app),
      previous: previous && previousTurn(previous),
    }),
  }).catch((error) => {
    if (signal.aborted) throw error;
    return null;
  });
  if (!response) return failed("offline", true);
  if (response.status === 503) return null;
  if (!response.ok || !response.body) return failed("general", response.status !== 400);

  let card: CardEvent | undefined;
  let answer: Answer | undefined;
  try {
    for await (const event of readEvents(response.body, turnId)) {
      if (event.type === "status") onStage(event.stage);
      else if (event.type === "card" || event.type === "confirm") card = event;
      else if (event.type === "clarify")
        answer = { result: { tool: "message" }, reply: { text: event.text, language: app.language, asks: true } };
      else if (event.type === "text") answer = textAnswer(event, card, question);
      else if (event.type === "error") {
        if (event.code === "budget_reached") return null;
        return failed(event.code === "model_unavailable" ? "model" : "general", event.canRetry);
      } else if (event.type === "done") return answer ?? failed("general", true);
    }
  } catch (error) {
    if (signal.aborted) throw error;
    console.error("The answer couldn't be read", error);
    return failed("interrupted", true);
  }
  // The connection closed before the server said it had finished.
  return failed("interrupted", true);
}

/** Server-sent events for one turn. Text can be split anywhere between network chunks, even inside a letter. */
export async function* readEvents(body: ReadableStream<Uint8Array>, turnId: string): AsyncGenerator<TurnEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let waiting = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      waiting += decoder.decode(value, { stream: !done });
      const blocks = waiting.split("\n\n");
      waiting = blocks.pop()!;
      for (const block of blocks) {
        const type = /^event: (.+)$/m.exec(block)?.[1];
        const data = /^data: (.+)$/m.exec(block)?.[1];
        if (!type || !data) throw new Error("An event was incomplete");
        const payload = JSON.parse(data);
        if (payload.turnId === turnId) yield { type, ...payload };
      }
      if (done) return;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

function textAnswer(event: Extract<TurnEvent, { type: "text" }>, card: CardEvent | undefined, { text, app }: Question): Answer {
  const { notFound, speech, language } = event;
  const reply: Reply = { text: event.text, language, speech };
  if (card) return { result: toCard(card, text, app), reply };
  if (notFound) {
    const paper = confirmedPaper(app);
    const field = paperField(notFound.field);
    // The page explains what to do first when no paper is confirmed.
    if (!paper) return { result: { tool: "document", field: field ?? "net" } };
    // Only this browser has numbers the person typed in or corrected, and it doesn't know which month they are for.
    if (field && paper.fields[field] && !notFound.month && !agentKnowsPaper(app))
      return { result: { tool: "document", field, paperId: paper.id } };
  }
  return { result: { tool: "message" }, reply };
}

/** The card for a tool the server ran. The server has already checked the inputs. */
export function toCard({ tool, inputs, facts, referenceDate }: CardEvent, question: string, app: AppState): Understood {
  switch (tool) {
    case "get_cash_flow":
      return { tool: "forecast" };
    case "find_savings":
      return { tool: "savings" };
    case "get_goals":
      return { tool: "goals", goalId: inputs.goalId as string | undefined };
    case "check_purchase":
      return { tool: "purchase", inputs: inputs as unknown as Extract<Understood, { tool: "purchase" }>["inputs"], wantsEmi: false };
    case "plan_break": {
      const { type, amount } = inputs as Extract<Understood, { tool: "break" }>["inputs"];
      return { tool: "break", inputs: { type, amount } };
    }
    case "draft_expense": {
      const draft = inputs as unknown as ExpenseDraft;
      return { tool: "expense", draft: { amount: draft.amount, date: draft.date, category: categoryId(draft.category, question, referenceDate) } };
    }
    case "search_documents": {
      const field = paperField((facts as { field?: string }).field);
      if (!field) throw new Error("The payslip answer has no known figure");
      return { tool: "document", field, paperId: confirmedPaper(app)?.id };
    }
  }
}

/** The model names a category in its own words, such as "Lunch". */
function categoryId(category: string, question: string, today: string): string {
  const name = category.trim().toLowerCase();
  const known = sampleCategories.find((item) => item.id === name || item.name.toLowerCase() === name);
  return known?.id ?? readExpense(normalise(`${category} ${question}`), today).category;
}

/** One earlier question, with the numbers now on its card, so "make it 52,000" works. */
export function previousTurn({ question, result, reply, state }: Turn): { text: string; reply: ToolDecision } | undefined {
  const decision = toDecision(result, reply, state);
  return decision && { text: question.slice(0, MAX_QUESTION), reply: decision };
}

function toDecision(result: Understood, reply: Reply | undefined, state: MoneyState): ToolDecision | undefined {
  const tool = (name: string, inputs: object): ToolDecision => ({ kind: "tool", tool: name, arguments: { ...inputs } });
  switch (result.tool) {
    case "forecast":
      return tool("get_cash_flow", {});
    case "savings":
      return tool("find_savings", {});
    case "goals":
      return tool("get_goals", { goalId: result.goalId });
    case "purchase":
      return tool("check_purchase", result.inputs);
    case "break":
      return tool("plan_break", { type: result.inputs.type, amount: result.inputs.amount, date: state.today });
    case "expense":
      return result.draft.amount > 0 ? tool("draft_expense", result.draft) : undefined;
    case "message":
      return reply?.asks ? { kind: "clarify", message: reply.text.slice(0, 360) } : undefined;
    default:
      return undefined;
  }
}
