import "server-only";
import { setTimeout as sleep } from "node:timers/promises";
import type { DocumentLanguage } from "./types";

/**
 * Server-only adapter for Sarvam Document AI (`/doc-ai/v1`) and
 * `embeddinggemma-2` (`POST /v2/embeddings`, 768-dim unit vectors).
 *
 * Uses native `fetch` (zero extra deps, immune to SDK `.d.ts` drift) and
 * mirrors `src/agent/sarvam.ts` retry/timeout rules:
 * - Retry ONCE on HTTP 429, 502, 503 only (respecting `Retry-After`).
 * - NEVER retry HTTP 400 or 402 (empty shared balance).
 * - Map internal `"or"` -> `"od-IN"` for Document AI (NOT `"or-IN"`).
 */

const DOC_AI_BASE = "https://api.sarvam.ai/doc-ai/v1";
const EMBEDDINGS_URL = "https://api.sarvam.ai/v2/embeddings";
const RETRYABLE_STATUS = new Set([429, 502, 503]);
const TERMINAL_JOB_STATUS = new Set(["completed", "partially_completed", "failed", "rejected"]);

const DOC_AI_TIMEOUT_MS = 45_000;
const EMBED_TIMEOUT_MS = 10_000;
const POLL_INTERVAL_MS = 2_000;

export type SarvamDocLanguage =
  | "en-IN"
  | "hi-IN"
  | "te-IN"
  | "ta-IN"
  | "kn-IN"
  | "ml-IN"
  | "mr-IN"
  | "bn-IN"
  | "gu-IN"
  | "pa-IN"
  | "od-IN";

/** Maps our internal short language code to Sarvam Document AI's BCP-47 code. */
export function toSarvamDocLanguage(lang: DocumentLanguage): SarvamDocLanguage {
  if (lang === "or") return "od-IN"; // Document AI requires od-IN, NOT or-IN
  return `${lang}-IN` as SarvamDocLanguage;
}

export class SarvamDocError extends Error {
  constructor(
    message: string,
    readonly statusCode?: number,
    readonly reason?: "balance_empty" | "rate_limited" | "parse_error",
  ) {
    super(message);
    this.name = "SarvamDocError";
  }
}

function getApiKey(): string {
  const key = process.env.SARVAM_API_KEY?.trim();
  if (!key) {
    throw new SarvamDocError("SARVAM_API_KEY is missing. Set it in .env.local.");
  }
  return key;
}

function retryDelayMs(header: string | null): number {
  if (header && /^\d+$/.test(header)) return Number(header) * 1_000;
  const date = header ? Date.parse(header) : NaN;
  return Number.isNaN(date) ? 1_000 : Math.max(0, date - Date.now());
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  options: { timeoutMs: number; step: string; signal?: AbortSignal },
): Promise<Response> {
  const startedAt = performance.now();
  const timeout = AbortSignal.timeout(options.timeoutMs);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;

  const attempt = async (num: number): Promise<Response> => {
    signal.throwIfAborted();
    const res = await fetch(url, { ...init, signal });
    if (res.ok) return res;

    console.warn("Sarvam document request failed", {
      step: options.step,
      attempt: num,
      status: res.status,
      durationMs: Math.round(performance.now() - startedAt),
    });

    if (res.status === 402) {
      throw new SarvamDocError("Sarvam balance exhausted (HTTP 402).", 402, "balance_empty");
    }
    if (res.status === 429 && num === 2) {
      throw new SarvamDocError("Sarvam rate limit exceeded (HTTP 429).", 429, "rate_limited");
    }
    if (!RETRYABLE_STATUS.has(res.status)) {
      throw new SarvamDocError(
        `Sarvam document request failed (${res.status}).`,
        res.status,
        "parse_error",
      );
    }
    return res;
  };

  const first = await attempt(1);
  if (first.ok) return first;

  const wait = retryDelayMs(first.headers.get("Retry-After"));
  if (performance.now() - startedAt + wait >= options.timeoutMs) {
    throw new SarvamDocError(
      `Sarvam document request failed (${first.status}).`,
      first.status,
      first.status === 429 ? "rate_limited" : "parse_error",
    );
  }
  await sleep(wait, undefined, { signal });
  const second = await attempt(2);
  if (second.ok) return second;

  throw new SarvamDocError(
    `Sarvam document request failed (${second.status}).`,
    second.status,
    second.status === 429 ? "rate_limited" : "parse_error",
  );
}

export interface SarvamJobResult {
  jobId: string;
  status: string;
  results: unknown;
}

/**
 * Submits an async Parse job (`/doc-ai/v1/job/parse`) with `output_format: "md"`
 * (preserves tables as HTML `<table>`) and polls until a terminal status.
 */
export async function parseDocumentWithSarvam(input: {
  bytes: Uint8Array;
  fileName: string;
  mimeType: string;
  language: DocumentLanguage;
  signal?: AbortSignal;
}): Promise<SarvamJobResult> {
  const apiKey = getApiKey();
  const form = new FormData();
  const blobBytes = new Uint8Array(input.bytes);
  form.append("file", new Blob([blobBytes], { type: input.mimeType }), input.fileName);
  form.append("language", toSarvamDocLanguage(input.language));
  form.append("output_format", "md");
  form.append("auto_orient", "true");
  form.append("digital_text", "true");

  const startRes = await fetchWithRetry(
    `${DOC_AI_BASE}/job/parse`,
    {
      method: "POST",
      headers: { "api-subscription-key": apiKey },
      body: form,
    },
    { timeoutMs: DOC_AI_TIMEOUT_MS, step: "doc_ai_parse_submit", signal: input.signal },
  );

  const started = (await startRes.json()) as { job_id?: string; status?: string };
  if (!started.job_id) {
    throw new SarvamDocError("Sarvam Parse returned no job_id.", undefined, "parse_error");
  }
  return pollAndFetchJob(started.job_id, apiKey, input.signal);
}

/**
 * Submits an async Extract job (`/doc-ai/v1/job/extract`) with a JSON schema.
 * Defaults to `mode: "basic"` (₹1.00/page) for single-page payslips/receipts/bills.
 */
export async function extractDocumentWithSarvam(input: {
  bytes: Uint8Array;
  fileName: string;
  mimeType: string;
  language: DocumentLanguage;
  schema: Record<string, unknown>;
  instructions?: string;
  mode?: "basic" | "advanced";
  signal?: AbortSignal;
}): Promise<SarvamJobResult> {
  const apiKey = getApiKey();
  const form = new FormData();
  const blobBytes = new Uint8Array(input.bytes);
  form.append("file", new Blob([blobBytes], { type: input.mimeType }), input.fileName);
  form.append("language", toSarvamDocLanguage(input.language));
  form.append("output_format", "json");
  form.append("mode", input.mode ?? "basic");
  form.append("auto_orient", "true");
  form.append("schema", JSON.stringify(input.schema));
  if (input.instructions) {
    form.append("instructions", input.instructions);
  }

  const startRes = await fetchWithRetry(
    `${DOC_AI_BASE}/job/extract`,
    {
      method: "POST",
      // If this is sent twice, Sarvam returns the first job instead of charging for another.
      headers: { "api-subscription-key": apiKey, "Idempotency-Key": crypto.randomUUID() },
      body: form,
    },
    { timeoutMs: DOC_AI_TIMEOUT_MS, step: "doc_ai_extract_submit", signal: input.signal },
  );

  const started = (await startRes.json()) as { job_id?: string; status?: string };
  if (!started.job_id) {
    throw new SarvamDocError("Sarvam Extract returned no job_id.", undefined, "parse_error");
  }
  return pollAndFetchJob(started.job_id, apiKey, input.signal);
}

async function pollAndFetchJob(
  jobId: string,
  apiKey: string,
  externalSignal?: AbortSignal,
): Promise<SarvamJobResult> {
  const deadline = performance.now() + DOC_AI_TIMEOUT_MS;
  let status = "pending";

  while (performance.now() < deadline) {
    const statusRes = await fetchWithRetry(
      `${DOC_AI_BASE}/job/${encodeURIComponent(jobId)}/status`,
      {
        method: "GET",
        headers: { "api-subscription-key": apiKey },
      },
      { timeoutMs: 10_000, step: "doc_ai_status", signal: externalSignal },
    );
    const body = (await statusRes.json()) as { status?: string };
    status = body.status ?? "unknown";
    if (TERMINAL_JOB_STATUS.has(status.toLowerCase())) break;
    await sleep(POLL_INTERVAL_MS, undefined, { signal: externalSignal });
  }

  const normalized = status.toLowerCase();
  if (!TERMINAL_JOB_STATUS.has(normalized) || normalized === "failed" || normalized === "rejected") {
    throw new SarvamDocError(`Sarvam Doc AI job ended with status: ${status}`, undefined, "parse_error");
  }

  const resultsRes = await fetchWithRetry(
    `${DOC_AI_BASE}/job/${encodeURIComponent(jobId)}/results`,
    {
      method: "GET",
      headers: { "api-subscription-key": apiKey },
    },
    { timeoutMs: 10_000, step: "doc_ai_results", signal: externalSignal },
  );

  return { jobId, status, results: await resultsRes.json() };
}

/**
 * Generates 768-dim unit-length vectors via `embeddinggemma-2`
 * (`POST https://api.sarvam.ai/v2/embeddings`).
 */
export async function embedTextsWithSarvam(
  inputs: string[],
  options?: { timeoutMs?: number; signal?: AbortSignal },
): Promise<number[][]> {
  if (inputs.length === 0) return [];
  const apiKey = getApiKey();

  const res = await fetchWithRetry(
    EMBEDDINGS_URL,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "embeddinggemma-2",
        input: inputs,
      }),
    },
    {
      timeoutMs: options?.timeoutMs ?? EMBED_TIMEOUT_MS,
      step: "doc_embeddings",
      signal: options?.signal,
    },
  );

  const payload = (await res.json()) as { data?: { embedding?: number[] }[] };
  const vectors = payload.data?.map((item) => item.embedding);
  if (!vectors || vectors.length !== inputs.length || vectors.some((v) => !Array.isArray(v))) {
    throw new SarvamDocError("Sarvam embeddings response shape was invalid.", undefined, "parse_error");
  }
  return vectors as number[][];
}

export function formatPassageForEmbedding(title: string, text: string): string {
  const safeTitle = title.trim() || "none";
  return `title: ${safeTitle} | text: ${text}`;
}

export function formatQueryForEmbedding(query: string): string {
  return `task: search result | query: ${query.trim()}`;
}
