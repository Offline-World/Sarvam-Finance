import "server-only";

const TIMEOUT_MS = 3_000;

/** Run one command on the Redis database that every hosted server shares. Vercel sets both variables when it is connected. */
export async function redis(...command: (string | number)[]): Promise<unknown> {
  const { KV_REST_API_URL: url, KV_REST_API_TOKEN: token } = process.env;
  if (!url || !token) throw new Error("KV_REST_API_URL or KV_REST_API_TOKEN is missing. Connect the Redis database to the Vercel project.");
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(command),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const { result, error } = (await response.json()) as { result?: unknown; error?: string };
  if (!response.ok || error) throw new Error(`Redis refused ${command[0]}: ${error ?? response.status}`);
  return result;
}
