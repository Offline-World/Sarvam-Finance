import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

const SHORTEST_KEY = 16;
const MAX_WRONG = 10;
const WAIT_MS = 10 * 60_000;
const MAX_ADDRESSES = 1_000;

/** The owner's key, or null when the status page is switched off. A key short enough to guess counts as none. */
export function statusKey(): string | null {
  const key = process.env.STATUS_KEY?.trim();
  return key && key.length >= SHORTEST_KEY ? key : null;
}

const digest = (text: string) => createHash("sha256").update(text).digest();

/** Wrong keys by address, in this server's memory only. They are never saved or logged. */
const wrong = new Map<string, { tries: number; until: number }>();

export type Access = "ok" | "wrong" | "wait";

/** Takes the same time whichever letter is wrong. After ten wrong keys, that address has to wait. */
export function checkKey(given: string | null, key: string, address: string): Access {
  const now = Date.now();
  const place = wrong.has(address) || wrong.size < MAX_ADDRESSES ? address : "others";
  const before = wrong.get(place);
  const tries = before && before.until > now ? before.tries : 0;
  if (tries >= MAX_WRONG) return "wait";
  // Opening the page without a key isn't a guess.
  if (!given) return "wrong";
  if (timingSafeEqual(digest(given), digest(key))) return "ok";
  for (const [other, { until }] of wrong) if (until <= now) wrong.delete(other);
  wrong.set(place, { tries: tries + 1, until: now + WAIT_MS });
  return "wrong";
}
