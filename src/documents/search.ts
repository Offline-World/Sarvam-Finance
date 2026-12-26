import "server-only";
import { embedTextsWithSarvam, formatQueryForEmbedding } from "./sarvam-doc";
import type { Passage } from "./types";

/**
 * Hybrid search entry point (`layers.md` contract: Agent -> Documents).
 *
 * Designed for Supabase Postgres `search_document_chunks` RPC (768-dim HNSW
 * `pgvector` + `tsvector` GIN fused with RRF `k=60`, filtered by `auth.uid()`
 * and `documents.status = 'ready'`). Enforces a strict timeout budget (default
 * 4s) and degrades gracefully to `[]` on any miss, timeout, or outage.
 */

export const DEFAULT_SEARCH_TIMEOUT_MS = 4_000;

export interface HybridSearchRpcRow {
  document_id: string;
  title: string;
  page: number;
  content: string;
  score: number;
}

export interface SearchDocumentsDeps {
  embedQuery?: (
    texts: string[],
    options: { timeoutMs: number; signal?: AbortSignal },
  ) => Promise<number[][]>;
  runHybridRpc: (params: {
    userId: string;
    queryText: string;
    queryEmbedding: number[];
    matchCount: number;
    rrfK: number;
    signal?: AbortSignal;
  }) => Promise<HybridSearchRpcRow[]>;
  timeoutMs?: number;
}

export function createSearchDocuments(deps: SearchDocumentsDeps) {
  const embedQuery = deps.embedQuery ?? embedTextsWithSarvam;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_SEARCH_TIMEOUT_MS;

  return async function searchDocuments(
    userId: string,
    query: string,
    limit = 5,
  ): Promise<Passage[]> {
    const cleanUserId = userId.trim();
    const cleanQuery = query.trim();
    if (!cleanUserId || !cleanQuery || limit <= 0) return [];

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const startedAt = performance.now();

    try {
      const [embedding] = await embedQuery([formatQueryForEmbedding(cleanQuery)], {
        timeoutMs,
        signal: controller.signal,
      });

      if (!embedding || embedding.length === 0) return [];

      const rows = await deps.runHybridRpc({
        userId: cleanUserId,
        queryText: cleanQuery,
        queryEmbedding: embedding,
        matchCount: Math.min(Math.max(1, Math.trunc(limit)), 20),
        rrfK: 60,
        signal: controller.signal,
      });

      return rows.map((row) => ({
        documentId: row.document_id,
        title: row.title,
        page: row.page,
        text: row.content,
        score: row.score,
      }));
    } catch (error) {
      console.warn("searchDocuments degraded to empty results", {
        errorType: error instanceof Error ? error.name : "unknown",
        durationMs: Math.round(performance.now() - startedAt),
      });
      return [];
    } finally {
      clearTimeout(timer);
    }
  };
}
