import { z } from "zod";
import type { TurnEvent } from "@/agent/events";
import { AgentError, runAgent, type ToolRun } from "@/agent/graph";
import { BudgetError, liveEnabled } from "@/agent/live";
import { documentFacts, documentInput, documentRequest } from "@/agent/payslip";
import { MAX_PAYSLIPS } from "@/documents/upload";
import { answerOnce } from "@/agent/saved-answers";
import { readMoneyState } from "@/agent/state";
import { toolCatalog, type ToolName } from "@/agent/tools";
import { confirmedPayslip } from "@/documents/payslip-figures";
import { noDocument, payslipAnswer } from "@/i18n/agent";
import { financeAnswer } from "@/i18n/financeAnswers";
import { LANGUAGES, type Language } from "@/i18n/languages";
import { SHOWN_ROLES } from "@/lib/money/roles";
import { recordQuestion } from "@/status/usage";
import { signAnswer } from "@/voice/answers";

const MAX_BODY = 200_000;
const MAX_HISTORY = 4;
export const maxDuration = 45;
const question = z.string().trim().min(1).max(1500);
const turnRequest = z.strictObject({
  conversationId: z.string().min(1).max(120),
  turnId: z.string().min(1).max(120),
  language: z.enum(LANGUAGES),
  /** Defaults to "me" for older clients that do not send a role. */
  role: z.enum(SHOWN_ROLES).optional(),
  input: z.strictObject({ kind: z.literal("text"), text: question }),
  /** The numbers on screen, so an answer here always matches Today. */
  state: z.unknown(),
  /** False for a person's own numbers. */
  sample: z.boolean(),
  /** Payslips the person has checked and confirmed in Papers, newest first. */
  payslips: z.array(confirmedPayslip).max(MAX_PAYSLIPS),
  /** Earlier questions in this chat, oldest first. */
  history: z.array(z.strictObject({
    text: question,
    reply: z.string().max(2_500).optional(),
    tool: z.strictObject({ name: z.string().max(64), arguments: z.record(z.string(), z.unknown()) }).optional(),
  })).max(MAX_HISTORY),
});

function readRequest(text: string) {
  if (text.length > MAX_BODY) throw new Error("The request is too large");
  const body = turnRequest.parse(JSON.parse(text));
  return { ...body, state: readMoneyState(body.state) };
}

/** Tools whose result the page can draw. */
const CARDS = new Set<ToolName>(["plan_break", "get_cash_flow", "get_goals", "find_savings", "check_purchase", "draft_expense", "search_documents", "check_dispatch", "check_slow_week", "what_if"]);

/** Cards about one decision. They still fit when the model looked something else up as well. */
const DECISIONS = new Set<ToolName>(["plan_break", "check_purchase", "draft_expense", "check_dispatch", "check_slow_week", "what_if"]);

/**
 * The one card that goes with an answer. A comparison of two things has none, because a card shows only one of them.
 * A general card has its own headline, so it only appears when it is the whole answer.
 */
function cardFor(runs: ToolRun[]) {
  const done = runs.filter((run) => CARDS.has(run.tool) && run.result.status === "ok" && (DECISIONS.has(run.tool) || runs.length === 1));
  const last = done.at(-1);
  const compared = done.some((run) => run.tool === last?.tool && JSON.stringify(run.inputs) !== JSON.stringify(last.inputs));
  return last?.result.status === "ok" && !compared ? { ...last, facts: last.result.facts } : undefined;
}

/** The sentence shown when the model's own wording can't be trusted. */
function fixedAnswer(tool: ToolName, facts: object, language: Language) {
  return tool === "search_documents" ? payslipAnswer(documentFacts.parse(facts), language) : financeAnswer(tool, facts, language);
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

  const { turnId, language, input, state, sample, history } = body;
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
      const startedAt = performance.now();
      let saved = true;
      let failure: Extract<TurnEvent, { type: "error" }>["code"] | undefined;

      try {
        emit({ type: "status", stage: "understanding" });
        const outcome = await answerOnce({
          turnId, text: input.text, language, state, payslips: body.payslips, history, role: body.role, signal,
          onCalculating: () => emit({ type: "status", stage: "calculating" }),
        }, (turn) => {
          saved = false;
          return runAgent(turn);
        }, body.role ?? "me");
        signal.throwIfAborted();
        if (outcome.kind === "ask") return emit({ type: "clarify", text: outcome.question });

        const { runs } = outcome;
        // The page explains how to add a paper, so a missing one keeps its own answer.
        const [only] = runs;
        if (runs.length === 1 && only.tool === "search_documents" && only.result.status === "not_found") {
          const { field } = documentRequest(documentInput.parse(only.inputs));
          return emit({ type: "text", text: noDocument(language), language, sample, beta, notFound: { field } });
        }

        const card = cardFor(runs);
        if (card) {
          const { tool, inputs, facts } = card;
          const draft = toolCatalog.find(({ name }) => name === tool)?.effect === "draft";
          emit({ type: draft ? "confirm" : "card", tool, inputs, facts, sample, referenceDate: state.today });
        }
        const text = outcome.kind === "answer" ? outcome.text
          // A change to the plan has no fixed sentence, so without a trusted one the question is asked again.
          : card && card.tool !== "what_if" && fixedAnswer(card.tool, card.facts, language);
        if (!text) throw new AgentError("The answer had numbers from nowhere.", true);
        emit({ type: "text", text, language, sample, beta, speech: signAnswer({ answer: text, language }) });
      } catch (error) {
        if (signal.aborted) return;
        if (error instanceof AgentError && error.cause instanceof BudgetError && error.cause.limitReached) {
          console.warn("Turn stopped by the spending limit", { turnId, reason: error.cause.message });
          failure = "budget_reached";
          emit({ type: "error", code: failure, canRetry: false });
        } else if (error instanceof AgentError) {
          console.warn("Turn failed at the model", { turnId, cause: String(error.cause) });
          failure = "model_unavailable";
          emit({ type: "error", code: failure, canRetry: error.retryable });
        } else {
          console.error("Turn failed", { turnId, error });
          failure = "calculation_failed";
          emit({ type: "error", code: failure, canRetry: false });
        }
      } finally {
        recordQuestion({ outcome: signal.aborted ? "stopped" : failure ? "failed" : "answered", saved, ms: performance.now() - startedAt, code: failure });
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
