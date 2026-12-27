import "server-only";
import { after } from "next/server";
import type { Failure, PaidCall } from "./shared";
import { connected, saveUse, type Use } from "./store";

/**
 * Counts what the AI is used for, for the private status page. It keeps numbers and codes, never words.
 * It is apart from the spending total: nothing here can allow, refuse or change a paid call.
 */

let waiting: Use | undefined;

/** Everything one request used is saved together, once its answer has been sent. A problem here never reaches the answer. */
function record(sums: Use["sums"], minute: Use["minute"] = {}, failure?: Omit<Failure, "at">) {
  if (!connected()) return;
  try {
    waiting ??= { sums: {}, minute: {}, failures: [] };
    for (const [to, amounts] of [[waiting.sums, sums], [waiting.minute, minute]])
      for (const [name, amount] of Object.entries(amounts)) to[name] = (to[name] ?? 0) + amount;
    if (failure) waiting.failures.push({ at: Date.now(), ...failure });
    after(save);
  } catch (error) {
    console.warn("AI use couldn't be recorded", error);
  }
}

async function save() {
  const use = waiting;
  // Several calls in one request each ask for this. The first one takes them all.
  if (!use) return;
  waiting = undefined;
  try {
    await saveUse(use);
  } catch (error) {
    console.warn("AI use couldn't be recorded", error);
  }
}

/** A short code from a fixed set, because an error's own message could repeat something a person wrote. */
export function failureCode(error: unknown): string {
  const { statusCode, name } = (error ?? {}) as { statusCode?: unknown; name?: unknown };
  if (typeof statusCode === "number") return `http_${statusCode}`;
  if (name === "TimeoutError" || name === "SarvamAITimeoutError") return "timeout";
  // Sarvam's client reports a lost connection, and a limit we set ourselves, without a status.
  return name === "SarvamAIError" || name === "SarvamDocError" ? "no_answer" : "other";
}

interface Tokens {
  input?: number;
  output?: number;
}

/** Run one paid call and count it. Its answer or its error comes back unchanged. */
export async function counted<T>(call: PaidCall | (string & {}), run: () => Promise<T>, tokens?: (reply: T) => Tokens): Promise<T> {
  const startedAt = performance.now();
  try {
    const reply = await run();
    const { input = 0, output = 0 } = tokens?.(reply) ?? {};
    record({ [`${call}:ok`]: 1, [`${call}:ms`]: Math.round(performance.now() - startedAt), ...(tokens && { [`${call}:in`]: input, [`${call}:out`]: output }) });
    return reply;
  } catch (error) {
    // The person left, so nothing went wrong.
    if ((error as Error | undefined)?.name !== "AbortError") record({ [`${call}:failed`]: 1 }, {}, { what: call, code: failureCode(error) });
    throw error;
  }
}

/** One question to Ask. `saved` means that an answer kept earlier was used, so no model was called. */
export function recordQuestion({ outcome, saved, ms, code }: { outcome: "answered" | "failed" | "stopped"; saved: boolean; ms: number; code?: string }) {
  const timed = outcome === "answered" && !saved;
  record(
    { asked: 1, [outcome]: 1, ...(saved && { saved: 1 }) },
    { asked: 1, ...(timed && { timed: 1, ms: Math.round(ms) }) },
    outcome === "failed" ? { what: "question", code: code ?? "other" } : undefined,
  );
}
