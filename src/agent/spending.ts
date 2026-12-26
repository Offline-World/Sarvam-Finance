import "server-only";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { redis } from "./redis";

const LOCAL_FILE = "sarvam-spend.json";
/** What the hosted servers have spent together, in rupees. */
const SHARED_KEY = "sarvam-spend";
/**
 * Redis runs a script without letting anything else in between, so no two servers can count over each other.
 * A missing total is an error, because starting from zero would forget what is already spent.
 */
const ADD_SCRIPT = `
local total = tonumber(redis.call('GET', KEYS[1]) or '')
if not total then return redis.error_reply('The spending total is missing') end
local amount, limit = tonumber(ARGV[1]), tonumber(ARGV[2])
if limit and total + amount > limit then return {tostring(total), 0} end
total = math.max(0, total + amount)
redis.call('SET', KEYS[1], string.format('%.6f', total))
return {tostring(total), 1}`;

/**
 * Add to what has been spent, unless that would pass the limit.
 * Returns the total so far and whether the amount was added.
 */
export async function addSpending(amount: number, limit?: number): Promise<{ total: number; added: boolean }> {
  if (process.env.VERCEL) {
    const reply = await redis("EVAL", ADD_SCRIPT, 1, SHARED_KEY, amount, limit ?? "");
    const [total, added] = Array.isArray(reply) ? reply.map(Number) : [];
    if (!Number.isFinite(total) || !Number.isFinite(added)) throw new Error("The spending total can't be read");
    return { total, added: added === 1 };
  }
  // Reading and writing without waiting keeps two requests from counting over each other.
  const total = readLocal();
  if (limit !== undefined && total + amount > limit) return { total, added: false };
  const next = Math.max(0, total + amount);
  writeLocal(next);
  return { total: next, added: true };
}

function localFile(): string {
  return process.env.SARVAM_LEDGER ?? path.join(/* turbopackIgnore: true */ process.cwd(), ".data", LOCAL_FILE);
}

function readLocal(): number {
  let text: string;
  try {
    text = readFileSync(localFile(), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return 0;
    throw error;
  }
  return readTotal(text);
}

function writeLocal(rupees: number) {
  mkdirSync(path.dirname(localFile()), { recursive: true });
  writeFileSync(localFile(), JSON.stringify({ rupees }));
}

function readTotal(text: string): number {
  const { rupees } = JSON.parse(text) as { rupees?: unknown };
  if (typeof rupees !== "number" || !(rupees >= 0)) throw new Error("The spending total can't be read");
  return rupees;
}
