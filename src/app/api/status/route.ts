import { liveEnabled, LIMITS } from "@/agent/live";
import { checkKey, statusKey } from "@/status/access";
import { checkMcp, timed } from "@/status/health";
import { readCounts } from "@/status/read";
import type { Counts, Status } from "@/status/shared";
import { connected } from "@/status/store";

/** Figures for the owner's private page. The key comes in a header, because addresses end up in logs. */

const HEADERS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };

export async function GET(request: Request) {
  // Read the request first: it also stops Next.js answering at build time, before the key is known.
  const given = request.headers.get("x-status-key");
  const key = statusKey();
  if (!key) return new Response(null, { status: 404, headers: HEADERS });
  const access = checkKey(given, key, request.headers.get("x-real-ip") ?? "unknown");
  if (access !== "ok") return Response.json({ code: access }, { status: access === "wait" ? 429 : 401, headers: HEADERS });

  let counts: Counts | null = null;
  const redis = connected()
    ? timed(async () => {
        counts = await readCounts();
        return "It answers, and every figure could be read.";
      })
    : { ok: false, ms: 0, at: Date.now(), detail: "It isn't connected here, so nothing is counted." };
  const [redisCheck, mcp] = await Promise.all([redis, checkMcp()]);
  const { VERCEL_DEPLOYMENT_ID, VERCEL_REGION, VERCEL_ENV, VERCEL_GIT_COMMIT_SHA } = process.env;
  const status: Status = {
    site: {
      deployment: VERCEL_DEPLOYMENT_ID || null,
      region: VERCEL_REGION || null,
      environment: VERCEL_ENV || null,
      commit: VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || null,
      time: Date.now(),
    },
    live: liveEnabled(),
    limit: LIMITS.hosted,
    checks: { redis: redisCheck, mcp },
    counts,
  };
  return Response.json(status, { headers: HEADERS });
}
