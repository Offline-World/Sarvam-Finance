import type { TurnEvent } from "@/agent/events";
import type { Earlier } from "@/agent/graph";
import type { Language } from "@/i18n/languages";
import { sampleCategories } from "@/lib/money/sample";
import type { Change } from "@/lib/money/explain";
import type { PurchaseRequest } from "@/lib/money/purchase";
import type { MoneyState } from "@/lib/money/types";
import { confirmedPaper, confirmedPayslips, paperField } from "../app/payslip";
import type { AppState, Turn } from "../app/store";
import { normalise, purposeOf, readExpense, type DispatchInputs, type ExpenseDraft, type Failure, type Reply, type Understood } from "./understand";

export const MAX_QUESTION = 1_500;
const MAX_HISTORY = 4;

export type Stage = Extract<TurnEvent, { type: "status" }>["stage"];
export type CardEvent = Extract<TurnEvent, { type: "card" | "confirm" }>;
type Answer = Pick<Turn, "result" | "reply">;

interface Question {
  turnId: string;
  /** The question, with the names of anything attached to it. */
  text: string;
  app: AppState;
  /** What to answer in. */
  language: Language;
  state: MoneyState;
  /** Goals, bills and papers the person pointed at. */
  mentions: string[];
  /** The questions before this one, oldest first. */
  before: Turn[];
}

const failed = (code: Failure, canRetry: boolean): Answer => ({ result: { tool: "failed", code, canRetry } });

/** Why the AI didn't read a question: it is busy or switched off, or the demo's credit is used up. */
export type NoAi = "unavailable" | "limitReached";

/** Ask the server. When it returns a reason instead of an answer, the caller can read the question another way. */
export async function askServer(
  question: Question,
  signal: AbortSignal,
  onStage: (stage: Stage) => void,
  onCard?: (card: CardEvent) => void | Promise<void>,
): Promise<Answer | NoAi> {
  const { turnId, text, app, language, state, mentions, before } = question;
  const papers = confirmedPayslips(app);
  const pointedAt = papers.filter(({ id }) => mentions.includes(id));
  if (text.length > MAX_QUESTION) return failed("tooLong", false);
  const response = await fetch("/api/agent/turn", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify({
      conversationId: app.turns[0]?.id ?? turnId,
      turnId,
      language,
      input: { kind: "text", text },
      state,
      role: app.role,
      sample: app.mode === "sample",
      // Pointing at a paper means the answer can only come from that one.
      payslips: pointedAt.length > 0 ? pointedAt : papers,
      history: before.flatMap(earlierTurn).slice(-MAX_HISTORY),
    }),
  }).catch((error) => {
    if (signal.aborted) throw error;
    return null;
  });
  if (!response) return failed("offline", true);
  // 429 is the site's own limit on how often one person can ask.
  if (response.status === 503 || response.status === 429) return "unavailable";
  if (!response.ok || !response.body) return failed("general", response.status !== 400);

  let card: CardEvent | undefined;
  let answer: Answer | undefined;
  try {
    for await (const event of readEvents(response.body, turnId)) {
      if (event.type === "status") onStage(event.stage);
      else if (event.type === "card" || event.type === "confirm") {
        card = event;
        await onCard?.(event);
        signal.throwIfAborted();
      } else if (event.type === "clarify")
        answer = { result: { tool: "message" }, reply: { text: event.text, language, asks: true } };
      else if (event.type === "text") answer = textAnswer(event, card, question);
      else if (event.type === "error") {
        // Reading the question by matching words beats an error when Sarvam is busy or the credit is used up.
        if (event.code === "calculation_failed") return failed("general", event.canRetry);
        return event.code === "budget_reached" ? "limitReached" : "unavailable";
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
  if (card) return { result: toCard(card, text), reply };
  // The page explains what to do first when no paper is confirmed.
  if (notFound && !confirmedPaper(app)) return { result: { tool: "document", field: paperField(notFound.field) ?? "net" } };
  return { result: { tool: "message" }, reply };
}

/** The card for a tool the server ran. The server has already checked the inputs. */
export function toCard({ tool, inputs, facts, compared, referenceDate }: CardEvent, question: string): Understood {
  if (compared)
    return { tool: "message", picture: tool === "what_if"
      ? { kind: "ways", changes: compared.map((one) => toChange(one, referenceDate)) }
      : { kind: "purchases", requests: compared as unknown as PurchaseRequest[] } };
  switch (tool) {
    case "get_cash_flow":
      return { tool: "forecast" };
    case "find_savings":
      return { tool: "savings" };
    case "get_goals":
      return { tool: "goals", goalId: inputs.goalId as string | undefined };
    case "check_purchase":
    {
      const purchase = inputs as unknown as PurchaseRequest;
      return { tool: "purchase", inputs: { ...purchase, purpose: purchase.purpose ?? purposeOf(question) }, wantsEmi: false };
    }
    case "plan_break": {
      const { type, amount } = inputs as Extract<Understood, { tool: "break" }>["inputs"];
      return { tool: "break", inputs: { type, amount } };
    }
    case "draft_expense": {
      const draft = inputs as unknown as ExpenseDraft;
      return { tool: "expense", draft: { amount: draft.amount, date: draft.date, category: categoryId(draft.category, question, referenceDate) } };
    }
    case "search_documents": {
      const { field: figure, documentId } = facts as { field?: string; documentId?: string };
      const field = paperField(figure);
      if (!field) throw new Error("The payslip answer has no known figure");
      return { tool: "document", field, paperId: documentId };
    }
    // The written answer, with a picture of the same calculation under it.
    case "check_dispatch": {
      const dispatch = inputs as unknown as DispatchInputs;
      return { tool: "message", ...(dispatch.changes?.length && { dispatch }), picture: { kind: "dispatch", request: dispatch } };
    }
    case "check_slow_week":
      return { tool: "message", picture: { kind: "slowWeek", drop: inputs.drop as number | undefined, payout: inputs.earned as number | undefined } };
    case "what_if":
      return { tool: "message", picture: { kind: "whatIf", change: toChange(inputs, referenceDate) } };
    default:
      throw new Error(`The page has no card for ${tool}`);
  }
}

/** The tool fills in the same two details when the model leaves them out. */
function toChange(inputs: Record<string, unknown>, today: string): Change {
  const { oneOff, newBill, ...rest } = inputs as {
    oneOff?: Omit<NonNullable<Change["oneOff"]>, "date"> & { date?: string }; newBill?: { amount: number; dayOfMonth?: number };
  };
  return {
    ...rest,
    ...(oneOff && { oneOff: { ...oneOff, date: oneOff.date ?? today } }),
    ...(newBill && { newBill: { ...newBill, dayOfMonth: newBill.dayOfMonth ?? 1 } }),
  };
}

/** The model names a category in its own words, such as "Lunch". */
function categoryId(category: string, question: string, today: string): string {
  const name = category.trim().toLowerCase();
  const known = sampleCategories.find((item) => item.id === name || item.name.toLowerCase() === name);
  return known?.id ?? readExpense(normalise(`${category} ${question}`), today).category;
}

/** One earlier question, with the numbers now on its card, so "make it 52,000" works. */
export function earlierTurn({ question, result, reply, state }: Turn): Earlier[] {
  const tool = toolShown(result, state);
  return reply || tool ? [{ text: question.slice(0, MAX_QUESTION), reply: reply?.text, tool }] : [];
}

function toolShown(result: Understood, state: MoneyState): Earlier["tool"] {
  switch (result.tool) {
    case "forecast":
      return { name: "get_cash_flow", arguments: {} };
    case "savings":
      return { name: "find_savings", arguments: {} };
    case "goals":
      return { name: "get_goals", arguments: { goalId: result.goalId } };
    case "purchase":
      return { name: "check_purchase", arguments: { ...result.inputs } };
    case "break":
      return { name: "plan_break", arguments: { type: result.inputs.type, amount: result.inputs.amount, date: state.today } };
    case "message":
      return result.dispatch ? { name: "check_dispatch", arguments: { ...result.dispatch } } : undefined;
    case "expense":
      return result.draft.amount > 0 ? { name: "draft_expense", arguments: { ...result.draft } } : undefined;
    default:
      return undefined;
  }
}
