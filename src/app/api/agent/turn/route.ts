import { z } from "zod";
import { decideTool, DecisionError, decisionSchema, type ToolDecision } from "@/agent/decision";
import type { TurnEvent } from "@/agent/events";
import { BudgetError, liveEnabled } from "@/agent/live";
import { documentFacts, documentInput, documentRequest } from "@/agent/payslip";
import { readMoneyState } from "@/agent/state";
import { isToolName, runTool, toolCatalog, validateToolArguments } from "@/agent/tools";
import { clarification, noDocument, payslipAnswer } from "@/i18n/agent";
import { financeAnswer } from "@/i18n/financeAnswers";
import { LANGUAGES } from "@/i18n/languages";
import type { Goal } from "@/lib/money/types";
import { signAnswer } from "@/voice/answers";

const MAX_BODY = 200_000;
const question = z.string().trim().min(1).max(1500);
const turnRequest = z.strictObject({
  conversationId: z.string().min(1).max(120),
  turnId: z.string().min(1).max(120),
  language: z.enum(LANGUAGES),
  input: z.strictObject({ kind: z.literal("text"), text: question }),
  /** The numbers on screen, so an answer here always matches Today. */
  state: z.unknown(),
  /** False for a person's own numbers. */
  sample: z.boolean(),
  /** The sample payslip has been checked and confirmed in Papers. */
  samplePayslip: z.boolean(),
  previous: z.strictObject({ text: question, reply: decisionSchema }).optional(),
});

function readRequest(text: string) {
  if (text.length > MAX_BODY) throw new Error("The request is too large");
  const body = turnRequest.parse(JSON.parse(text));
  const reply = body.previous?.reply;
  const issue = reply?.kind === "tool" && validateToolArguments(reply.tool, reply.arguments);
  if (issue) throw new Error(`previous: ${issue}`);
  return { ...body, state: readMoneyState(body.state) };
}

/** Models sometimes link a purchase to a goal nobody mentioned. Goal money is only used when the goal is named. */
function withNamedGoalOnly(decision: Extract<ToolDecision, { kind: "tool" }>, text: string, goals: Goal[], previous?: ToolDecision) {
  const { goalId, ...rest } = decision.arguments;
  if (decision.tool !== "check_purchase" || goalId === undefined) return decision.arguments;
  const named = goals.some(({ id, name }) => id === goalId && name.trim() && text.toLowerCase().includes(name.trim().toLowerCase()));
  const kept = previous?.kind === "tool" && previous.arguments.goalId === goalId;
  return named || kept ? decision.arguments : rest;
}

export async function POST(request: Request) {
  let body: ReturnType<typeof readRequest>;
  try {
    body = readRequest(await request.text());
  } catch (error) {
    console.warn("Turn request refused", { reason: error instanceof z.ZodError ? z.prettifyError(error) : String(error) });
    return Response.json({ error: "invalid_turn_request" }, { status: 400 });
  }
  if (!liveEnabled()) return Response.json({ error: "live_model_disabled" }, { status: 503 });

  const { turnId, language, input, state, sample, previous } = body;
  const encoder = new TextEncoder();
  const canceled = new AbortController();
  const signal = AbortSignal.any([request.signal, canceled.signal]);

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = ({ type, ...payload }: TurnEvent) => {
        if (signal.aborted) return;
        controller.enqueue(encoder.encode(`event: ${type}\ndata: ${JSON.stringify({ turnId, ...payload })}\n\n`));
      };
      const beta = !["en", "hi", "te"].includes(language);

      try {
        emit({ type: "status", stage: "understanding" });
        const decision = await decideTool({
          text: input.text, language, turnId, referenceDate: state.today, previous,
          goals: state.goals.map(({ id, name }) => ({ id, name })),
          tools: toolCatalog, validateArguments: validateToolArguments, signal,
        });
        signal.throwIfAborted();

        if (decision.kind === "clarify") return emit({ type: "clarify", text: decision.message });
        if (decision.kind === "unsupported") return emit({ type: "text", text: decision.message, language, sample, beta });
        const { tool } = decision;
        if (!isToolName(tool)) throw new Error(`Unknown tool ${tool}`);

        emit({ type: "status", stage: "calculating" });
        const inputs = withNamedGoalOnly(decision, input.text, state.goals, previous?.reply);
        const result = tool === "search_documents" && !body.samplePayslip
          ? { status: "not_found" as const, message: "The sample payslip isn't confirmed.", field: undefined }
          : await runTool(state, tool, inputs);
        signal.throwIfAborted();

        if (tool === "search_documents" && result.status === "not_found") {
          const { field, periods } = documentRequest(documentInput.parse(inputs));
          const notFound = { field, month: periods.length > 0 };
          return emit({ type: "text", text: noDocument(language), language, sample, beta, notFound });
        }
        if (result.status !== "ok") {
          const field = "field" in result ? result.field : undefined;
          return emit({ type: "clarify", text: clarification(tool, field, language) ?? result.message });
        }

        const draft = toolCatalog.find(({ name }) => name === tool)?.effect === "draft";
        emit({ type: draft ? "confirm" : "card", tool, inputs, facts: result.facts, sample, referenceDate: state.today });
        const text = tool === "search_documents"
          ? payslipAnswer(documentFacts.parse(result.facts), language)
          : financeAnswer(tool, result.facts, language);
        emit({ type: "text", text, language, sample, beta, speech: signAnswer({ answer: text, language }) });
      } catch (error) {
        if (signal.aborted) return;
        if (error instanceof DecisionError && error.cause instanceof BudgetError) {
          console.warn("Turn stopped by the spending limit", { turnId, reason: error.cause.message });
          emit({ type: "error", code: "budget_reached", canRetry: false });
        } else if (error instanceof DecisionError) {
          console.warn("Turn failed at the model", { turnId, cause: String(error.cause) });
          emit({ type: "error", code: "model_unavailable", canRetry: error.retryable });
        } else {
          console.error("Turn failed", { turnId, error });
          emit({ type: "error", code: "calculation_failed", canRetry: false });
        }
      } finally {
        emit({ type: "done" });
        if (!canceled.signal.aborted) controller.close();
      }
    },
    cancel(reason) {
      canceled.abort(reason);
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store, no-transform" },
  });
}
