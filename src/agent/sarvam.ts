import "server-only";
import { setTimeout as sleep } from "node:timers/promises";
import { SarvamAIClient, SarvamAIError, type SarvamAI } from "sarvamai";

const TIMEOUT_MS = 12_000;
const RETRYABLE_STATUS = new Set([429, 502, 503]);

type ChatRequest = Omit<SarvamAI.CreateChatCompletionV2Request, "stream"> & { max_tokens: number };

interface CallContext {
  turnId: string;
  step: string;
  promptVersion: string;
  signal?: AbortSignal;
}

export async function completeWithSarvam(request: ChatRequest, context: CallContext) {
  const apiSubscriptionKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiSubscriptionKey) throw new Error("SARVAM_API_KEY is missing. Set it in .env.local.");

  const client = new SarvamAIClient({ apiSubscriptionKey, maxRetries: 0 });
  const startedAt = performance.now();
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const abortSignal = context.signal ? AbortSignal.any([context.signal, timeout]) : timeout;
  const { turnId, step, promptVersion } = context;

  const send = async (attempt: number) => {
    const attemptStartedAt = performance.now();
    const log = { turnId, step, promptVersion, model: request.model, attempt };
    try {
      abortSignal.throwIfAborted();
      const response = await client.chat.completionsV2({ ...request, stream: false }, { abortSignal });
      const choice = response?.choices?.[0];
      if (!choice?.message || typeof choice.finish_reason !== "string") {
        throw new Error("Sarvam returned a completion without a message or finish reason.");
      }
      console.info("Sarvam chat completion", {
        ...log,
        status: choice.finish_reason,
        durationMs: Math.round(performance.now() - attemptStartedAt),
        inputTokens: response.usage?.prompt_tokens,
        outputTokens: response.usage?.completion_tokens,
      });
      return response;
    } catch (error) {
      console.warn("Sarvam chat completion failed", {
        ...log,
        status: error instanceof SarvamAIError ? error.statusCode : undefined,
        errorType: error instanceof Error ? error.name : "unknown",
        durationMs: Math.round(performance.now() - attemptStartedAt),
      });
      throw error;
    }
  };

  try {
    return await send(1);
  } catch (error) {
    if (!(error instanceof SarvamAIError) || !RETRYABLE_STATUS.has(error.statusCode ?? 0) || abortSignal.aborted) {
      throw error;
    }

    const wait = retryDelay(error.rawResponse?.headers.get("Retry-After"));
    if (performance.now() - startedAt + wait >= TIMEOUT_MS) throw error;
    await sleep(wait, undefined, { signal: abortSignal });
    return send(2);
  }
}

function retryDelay(header: string | undefined | null): number {
  if (header && /^\d+$/.test(header)) return Number(header) * 1_000;
  const date = header ? Date.parse(header) : NaN;
  return Number.isNaN(date) ? 1_000 : Math.max(0, date - Date.now());
}
