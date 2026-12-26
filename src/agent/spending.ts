import "server-only";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { BlobPreconditionFailedError, get, put } from "@vercel/blob";

/** The one file every hosted server adds to. Deleting it starts the total again from zero. */
const SHARED_FILE = "sarvam-spend.json";
const TRIES = 6;

/**
 * Add to what has been spent, unless that would pass the limit.
 * Returns the total so far and whether the amount was added.
 */
export async function addSpending(amount: number, limit = Infinity): Promise<{ total: number; added: boolean }> {
  const add = (total: number) =>
    total + amount > limit ? { total, added: false } : { total: Math.max(0, total + amount), added: true };

  if (!process.env.VERCEL) {
    // Reading and writing without waiting keeps two requests from counting over each other.
    const result = add(readLocal());
    if (result.added) writeLocal(result.total);
    return result;
  }
  for (let attempt = 1; attempt <= TRIES; attempt++) {
    const file = await get(SHARED_FILE, { access: "private", useCache: false });
    if (file && file.statusCode !== 200) throw new Error(`${SHARED_FILE} couldn't be read`);
    const result = add(file ? readTotal(await new Response(file.stream).text()) : 0);
    if (!result.added) return result;
    try {
      // Only succeeds if no other server has written since we read it, or created it first.
      await put(SHARED_FILE, JSON.stringify({ rupees: result.total }), {
        access: "private", contentType: "application/json", ...(file && { allowOverwrite: true, ifMatch: file.blob.etag }),
      });
      return result;
    } catch (error) {
      // A second server creating the file gets a different error, so that one is tried again too.
      if (file && !(error instanceof BlobPreconditionFailedError)) throw error;
      await sleep(Math.random() * 100 * attempt);
    }
  }
  throw new Error("Too many requests are updating the spending total");
}

function localFile(): string {
  return process.env.SARVAM_LEDGER ?? path.join(/* turbopackIgnore: true */ process.cwd(), ".data", SHARED_FILE);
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
