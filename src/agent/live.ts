import "server-only";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { todayFrom } from "../lib/money/dates";

/** Every route that can spend Sarvam credit checks this first. */
export function liveEnabled(): boolean {
  return process.env.SARVAM_DEMO_LIVE === "1";
}

/** The team's limit for all testing, in rupees including GST. */
const LIMIT = 20;
const GST = 1.18;
/** Rupees per million tokens, before GST. Read from api.sarvam.ai/v2/models on 26 December 2026. */
const TOKEN_PRICES = {
  "deepseekv4.1-flash-1214": { input: 14, output: 55 },
  "sarvam-105b": { input: 10, output: 25 },
  "sarvam-prism": { input: 4, output: 0 },
};
/** Sarvam calls the token prices introductory and hasn't published the next ones. */
const PRICES_KNOWN_THROUGH = "2026-12-31";
const SPEECH_TO_TEXT_PER_MINUTE = 0.49;
const TEXT_TO_SPEECH_PER_1000 = { "bulbul:v4-flash": 2, "bulbul:v3": 3 };

/** The next request could pass the limit, or its cost can't be known. */
export class BudgetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BudgetError";
  }
}

export function tokenCost(model: string, input: number, output: number): number {
  const price = TOKEN_PRICES[model as keyof typeof TOKEN_PRICES];
  if (!price) throw new BudgetError(`No price is recorded for ${model}`);
  return ((input * price.input + output * price.output) / 1_000_000) * GST;
}

/** The most a text request can cost. A token is at least one byte, so bytes never undercount. */
export function mostTokenCost(model: string, sent: unknown, maxOutput: number): number {
  return tokenCost(model, Buffer.byteLength(JSON.stringify(sent)), maxOutput);
}

export function listeningCost(seconds: number): number {
  return (seconds / 60) * SPEECH_TO_TEXT_PER_MINUTE * GST;
}

export function speakingCost(model: string, characters: number): number {
  const price = TEXT_TO_SPEECH_PER_1000[model as keyof typeof TEXT_TO_SPEECH_PER_1000];
  if (!price) throw new BudgetError(`No price is recorded for ${model}`);
  return (characters / 1_000) * price * GST;
}

/**
 * Set aside the most a request can cost, before sending it.
 * Call the result with the real cost afterwards. If that never happens, the full amount stays counted.
 */
export function reserve(most: number): (actual: number) => void {
  // Each server would keep its own count, so the limit wouldn't hold. Needs a shared store first.
  if (process.env.VERCEL) throw new BudgetError("Hosted servers need a shared spending counter before live calls");
  if (todayFrom(new Date()) > PRICES_KNOWN_THROUGH) throw new BudgetError("Check Sarvam's prices for 2027 in live.ts first");
  const before = Number(process.env.SARVAM_SPENT_RUPEES?.trim() || NaN);
  if (!(before >= 0)) throw new BudgetError("Set SARVAM_SPENT_RUPEES to what the Sarvam dashboard shows as spent so far");
  const counted = readCounted();
  if (before + counted + most > LIMIT)
    throw new BudgetError(`₹${(before + counted).toFixed(2)} of ₹${LIMIT} is used, and this request could cost ₹${most.toFixed(2)}`);
  writeCounted(counted + most);
  return (actual) => writeCounted(Math.max(0, readCounted() - most + actual));
}

function ledger(): string {
  return process.env.SARVAM_LEDGER ?? path.join(/* turbopackIgnore: true */ process.cwd(), ".data", "sarvam-spend.json");
}

// Reading and writing without waiting keeps two requests from counting over each other.
function readCounted(): number {
  let text: string;
  try {
    text = readFileSync(ledger(), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return 0;
    throw error;
  }
  const { rupees } = JSON.parse(text) as { rupees?: unknown };
  if (typeof rupees !== "number" || !(rupees >= 0)) throw new BudgetError(`${ledger()} can't be read`);
  return rupees;
}

function writeCounted(rupees: number) {
  mkdirSync(path.dirname(ledger()), { recursive: true });
  writeFileSync(ledger(), JSON.stringify({ rupees }));
}
