import "server-only";
import { setTimeout as sleep } from "node:timers/promises";
import { SarvamAIClient, SarvamAIError, type SarvamAI } from "sarvamai";
import { counted } from "../status/usage";
import { mostTokenCost, reserve, tokenCost } from "./live";

const TIMEOUT_MS = 12_000;
const RETRYABLE_STATUS = new Set([429, 502, 503]);

export type ChatRequest = Omit<SarvamAI.CreateChatCompletionV2Request, "stream"> & { max_tokens: number };

interface CallContext {
  turnId: string;
  step: string;
  promptVersion: string;
  signal?: AbortSignal;
  /** How long the model may take. Updating the spending total first doesn't count towards it. */
  timeoutMs?: number;
  /** The longest wait before the one retry, when Sarvam is busy. */
  maxWaitMs?: number;
  /** Where the money comes from. The shared total, unless the turn has already set some aside. */
  reserve?: typeof reserve;
}

function sarvamClient() {
  const apiSubscriptionKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiSubscriptionKey) throw new Error("SARVAM_API_KEY is missing. Set it in .env.local.");
  return new SarvamAIClient({ apiSubscriptionKey, maxRetries: 0 });
}

export class SarvamInvalidResponseError extends Error {}

export async function completeWithSarvam(request: ChatRequest, context: CallContext) {
  const client = sarvamClient();
  const startedAt = performance.now();
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const abortSignal = context.signal ? AbortSignal.any([context.signal, timeout]) : timeout;
  const { turnId, step, promptVersion } = context;

  const send = async (attempt: number) => {
    const attemptStartedAt = performance.now();
    const log = { turnId, step, promptVersion, model: request.model, attempt };
    let settle: Settle | undefined;
    try {
      abortSignal.throwIfAborted();
      settle = await (context.reserve ?? reserve)(mostTokenCost(request.model, [request.messages, request.tools], request.max_tokens));
      const response = await counted(
        request.model,
        () => withinTime(abortSignal, context.timeoutMs, (abortSignal) => client.chat.completionsV2({ ...request, stream: false }, { abortSignal })),
        (reply) => ({ input: reply?.usage?.prompt_tokens, output: reply?.usage?.completion_tokens }),
      );
      const usage = response?.usage;
      if (usage) await settle(tokenCost(request.model, usage.prompt_tokens, usage.completion_tokens));
      const choice = response?.choices?.[0];
      if (!choice?.message || typeof choice.finish_reason !== "string") {
        throw new SarvamInvalidResponseError("Sarvam returned a completion without a message or finish reason.");
      }
      console.info("Sarvam chat completion", {
        ...log,
        status: choice.finish_reason,
        durationMs: Math.round(performance.now() - attemptStartedAt),
        inputTokens: response.usage?.prompt_tokens,
        outputTokens: response.usage?.completion_tokens,
        reasoningTokens: response.usage?.completion_tokens_details?.reasoning_tokens,
      });
      return response;
    } catch (error) {
      if (wasRefused(error)) await settle?.(0);
      console.warn("Sarvam chat completion failed", {
        ...log,
        status: error instanceof SarvamAIError ? error.statusCode : undefined,
        retryAfter: error instanceof SarvamAIError ? error.rawResponse?.headers.get("Retry-After") : undefined,
        errorType: error instanceof Error ? error.name : "unknown",
        durationMs: Math.round(performance.now() - attemptStartedAt),
      });
      throw error;
    }
  };

  try {
    return await send(1);
  } catch (error) {
    if (!(error instanceof SarvamAIError)
      || !RETRYABLE_STATUS.has(error.statusCode ?? 0) || abortSignal.aborted) {
      throw error;
    }

    const wait = retryDelay(error.rawResponse?.headers.get("Retry-After"));
    if (wait > (context.maxWaitMs ?? TIMEOUT_MS) || performance.now() - startedAt + wait >= TIMEOUT_MS) throw error;
    await sleep(wait, undefined, { signal: abortSignal });
    return send(2);
  }
}

export async function rankWithPrism(text: string, criteria: Record<string, string>, context: CallContext) {
  const client = sarvamClient();
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const abortSignal = context.signal ? AbortSignal.any([context.signal, timeout]) : timeout;
  const log = { turnId: context.turnId, step: context.step, model: "sarvam-prism" };
  const start = performance.now();
  let settle: Settle | undefined;
  try {
    abortSignal.throwIfAborted();
    settle = await (context.reserve ?? reserve)(mostTokenCost("sarvam-prism", [text, criteria], 0));
    const response = await counted("sarvam-prism", () => withinTime(abortSignal, context.timeoutMs, (abortSignal) => client.decisions.create({
      model: "sarvam-prism",
      state: text,
      questions: { route: { type: "choice", criteria } },
    }, { abortSignal })), (reply) => ({ input: reply?.usage?.input_tokens, output: reply?.usage?.output_tokens }));
    if (response.usage) await settle(tokenCost("sarvam-prism", response.usage.input_tokens, 0));
    console.info("Sarvam decision", {
      ...log,
      durationMs: Math.round(performance.now() - start),
      inputTokens: response.usage?.input_tokens,
      outputTokens: response.usage?.output_tokens,
    });
    const answer = response.answers?.route;
    if (answer?.type !== "choice" || !answer.probabilities) {
      throw new SarvamInvalidResponseError("Prism returned no routing probabilities.");
    }
    return answer.probabilities;
  } catch (error) {
    if (wasRefused(error)) await settle?.(0);
    console.warn("Sarvam decision failed", {
      ...log,
      durationMs: Math.round(performance.now() - start),
      status: error instanceof SarvamAIError ? error.statusCode : undefined,
      errorType: error instanceof Error ? error.name : "unknown",
    });
    throw error;
  }
}

type Settle = Awaited<ReturnType<typeof reserve>>;

/** Sarvam turned the request away before doing any work, so it cost nothing. After a timeout or a server error, that isn't certain. */
function wasRefused(error: unknown): boolean {
  return error instanceof SarvamAIError && error.statusCode !== undefined && error.statusCode >= 400 && error.statusCode < 500;
}

async function withinTime<T>(signal: AbortSignal, timeoutMs: number | undefined, run: (signal: AbortSignal) => Promise<T>) {
  const limited = timeoutMs === undefined ? signal : AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
  try {
    return await run(limited);
  } catch (error) {
    // Report running out of time as that, not as the client's own abort error.
    limited.throwIfAborted();
    throw error;
  }
}

export function retryDelay(header: string | undefined | null): number {
  if (header && /^\d+$/.test(header)) return Number(header) * 1_000;
  const date = header ? Date.parse(header) : NaN;
  return Number.isNaN(date) ? 1_000 : Math.max(0, date - Date.now());
}
