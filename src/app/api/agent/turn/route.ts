import { z } from "zod";
import { decideTool, DecisionError } from "../../../../agent/decision";
import { createSampleSnapshot } from "../../../../agent/sample";
import { runTool, toolCatalog, validateToolArguments } from "../../../../agent/tools";
import { todayFrom } from "../../../../lib/money/dates";
import { LANGUAGES } from "@/i18n/languages";
import { noDocument, payslipAnswer } from "@/i18n/agent";
import { financeAnswer } from "@/i18n/financeAnswers";
import { documentFacts } from "@/agent/payslip";
import { rememberAnswer, speechSession } from "@/voice/answers";

const turnRequest = z.strictObject({
  conversationId: z.string().min(1).max(120),
  turnId: z.string().min(1).max(120),
  language: z.enum(LANGUAGES),
  input: z.strictObject({ kind: z.literal("text"), text: z.string().trim().min(1).max(1500) }),
});

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = turnRequest.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_turn_request" }, { status: 400 });
  }
  if (process.env.SARVAM_DEMO_LIVE !== "1") {
    return Response.json({ error: "live_model_disabled" }, { status: 503 });
  }

  const { turnId, language, input } = parsed.data;
  const session = speechSession(request) ?? crypto.randomUUID();
  const encoder = new TextEncoder();
  const canceled = new AbortController();
  const signal = AbortSignal.any([request.signal, canceled.signal]);

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (type: string, payload: object = {}) => {
        if (signal.aborted) return;
        const data = JSON.stringify({ turnId, ...payload });
        controller.enqueue(encoder.encode(`event: ${type}\ndata: ${data}\n\n`));
      };

      try {
        const referenceDate = todayFrom(new Date());
        const snapshot = createSampleSnapshot(referenceDate);
        emit("status", { stage: "understanding" });
        const decision = await decideTool({
          text: input.text, language, turnId, referenceDate,
          goals: snapshot.goals.map(({ id, name }) => ({ id, name })),
          tools: toolCatalog, validateArguments: validateToolArguments, signal,
        });
        signal.throwIfAborted();

        if (decision.kind !== "tool") {
          emit(decision.kind === "clarify" ? "clarify" : "text", { text: decision.message });
          return;
        }

        emit("status", { stage: "calculating" });
        const result = await runTool(snapshot, decision.tool, decision.arguments);
        signal.throwIfAborted();
        if (result.status !== "ok") {
          if (decision.tool === "search_documents" && result.status === "not_found") {
            emit("text", { text: noDocument(language), language, sample: true });
          } else {
            emit("clarify", { text: result.message });
          }
          return;
        }

        const currentDate = todayFrom(new Date());
        const rollover = currentDate !== referenceDate ? {
          currentDate,
          text: `This estimate is for ${referenceDate} (IST). It is now ${currentDate}.`,
          action: `Recalculate for ${currentDate}`,
        } : undefined;
        const tool = toolCatalog.find(({ name }) => name === decision.tool);
        emit(tool?.effect === "draft" ? "confirm" : "card", {
          tool: decision.tool, inputs: decision.arguments, facts: result.facts, sample: true, referenceDate, rollover,
        });
        const text = decision.tool === "search_documents"
          ? payslipAnswer(documentFacts.parse(result.facts), language)
          : financeAnswer(decision.tool, result.facts, language);
        rememberAnswer(session, turnId, { answer: text, language });
        emit("text", { text, language, sample: true, beta: !["en", "hi", "te"].includes(language) });
      } catch (error) {
        if (!signal.aborted) {
          const modelError = error instanceof DecisionError;
          if (!modelError) console.error("Demo agent turn failed", { turnId, error });
          emit("error", { code: modelError ? "model_unavailable" : "calculation_failed", canRetry: modelError && error.retryable });
        }
      } finally {
        emit("done");
        if (!canceled.signal.aborted) controller.close();
      }
    },
    cancel(reason) {
      canceled.abort(reason);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "Set-Cookie": `sampleVoice=${session}; HttpOnly; SameSite=Strict; Path=/api/agent; Max-Age=600`,
    },
  });
}
