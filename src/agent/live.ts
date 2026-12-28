import "server-only";
import { after } from "next/server";
import { todayFrom } from "../lib/money/dates";
import { addSpending } from "./spending";

/** Every route that can spend Sarvam credit checks this first. */
export function liveEnabled(): boolean {
  return process.env.SARVAM_DEMO_LIVE === "1";
}

/** The most the app may spend, in rupees including GST. One Sarvam credit is ₹1. Raise it to switch AI back on. */
const LIMITS = {
  /** Shared by everyone who opens the live site. */
  hosted: 300,
  /** Each laptop counts its own. */
  laptop: 75,
};
export const spendingLimit = () => (process.env.VERCEL ? LIMITS.hosted : LIMITS.laptop);
const GST = 1.18;
/** Rupees per million tokens, before GST. Read from api.sarvam.ai/v2/models on 26 December 2026. */
const TOKEN_PRICES = {
  "deepseekv4.1-flash-1214": { input: 14, output: 55 },
  "sarvam-105b": { input: 10, output: 25 },
  "sarvam-prism": { input: 4, output: 0 },
};
/** Sarvam calls most of the token prices introductory, "through the end of 2026", and hasn't published the next ones. */
const INTRODUCTORY_THROUGH = "2026-12-31";
/** Rahul's decision on 27 December 2026: until then, count each token at double, so the total is unlikely to be too low. */
const AFTER_INTRODUCTORY = 2;
/** Nothing is sent after this. Check Sarvam's real prices before moving it. */
const PRICES_ASSUMED_THROUGH = "2027-01-31";
const SPEECH_TO_TEXT_PER_MINUTE = 0.49;
/** Read from docs.sarvam.ai on 28 December 2026. No extra charge is listed for `output_rules`. */
const DICTATE_PER_MINUTE = 0.5;
/** Document AI, Extract in basic mode. Read from docs.sarvam.ai on 26 December 2026. */
const READING_PER_PAGE = 1;
/** Pay-as-you-go, before GST. https://www.sarvam.ai/api-pricing */
const TRANSLATION_PER_1000 = 2;
const TEXT_TO_SPEECH_PER_1000 = { "bulbul:v4-flash": 2, "bulbul:v3": 3 };

/** The next request could pass the limit, or its cost can't be known. */
export class BudgetError extends Error {
  /** True only when the app's whole limit is used up, so the page can say so. */
  readonly limitReached: boolean;
  constructor(message: string, { limitReached = false, ...options }: ErrorOptions & { limitReached?: boolean } = {}) {
    super(message, options);
    this.name = "BudgetError";
    this.limitReached = limitReached;
  }
}

/** What token prices are multiplied by today. A limit for one question has to grow with it. */
export const priceIncrease = () => (todayFrom(new Date()) > INTRODUCTORY_THROUGH ? AFTER_INTRODUCTORY : 1);

export function tokenCost(model: string, input: number, output: number): number {
  const price = TOKEN_PRICES[model as keyof typeof TOKEN_PRICES];
  if (!price) throw new BudgetError(`No price is recorded for ${model}`);
  return ((input * price.input + output * price.output) / 1_000_000) * priceIncrease() * GST;
}

/** The most a text request can cost. A token is at least one byte, so bytes never undercount. */
export function mostTokenCost(model: string, sent: unknown, maxOutput: number): number {
  return tokenCost(model, Buffer.byteLength(JSON.stringify(sent)), maxOutput);
}

export function listeningCost(seconds: number): number {
  return (seconds / 60) * SPEECH_TO_TEXT_PER_MINUTE * GST;
}

export function dictateCost(seconds: number): number {
  return (seconds / 60) * DICTATE_PER_MINUTE * GST;
}

export function speakingCost(model: string, characters: number): number {
  const price = TEXT_TO_SPEECH_PER_1000[model as keyof typeof TEXT_TO_SPEECH_PER_1000];
  if (!price) throw new BudgetError(`No price is recorded for ${model}`);
  return (characters / 1_000) * price * GST;
}

export function translationCost(characters: number): number {
  return (characters / 1_000) * TRANSLATION_PER_1000 * GST;
}

export function readingCost(pages: number): number {
  return pages * READING_PER_PAGE * GST;
}

export interface Purse {
  reserve: typeof reserve;
  /** Give back what wasn't used, once the answer has been sent. */
  close: () => void;
}

/**
 * Set aside enough for a whole question in one go, so a question updates the shared total twice, not on every call.
 * Calls then take from it, and one that could cost more than is left is refused.
 */
export async function openPurse(most: number): Promise<Purse> {
  const settle = await reserve(most);
  let spent = 0;
  return {
    async reserve(amount) {
      if (spent + amount > most) throw new BudgetError(`This question already used ₹${spent.toFixed(2)} of its ₹${most}`);
      spent += amount;
      return async (actual) => {
        spent += actual - amount;
      };
    },
    close: () => after(() => settle(spent)),
  };
}

/**
 * Set aside the most a request can cost, before sending it.
 * Call the result with the real cost afterwards. If that never happens, the full amount stays counted.
 */
export async function reserve(most: number): Promise<(actual: number) => Promise<void>> {
  if (todayFrom(new Date()) > PRICES_ASSUMED_THROUGH) throw new BudgetError("Check Sarvam's 2027 prices in live.ts first");
  const limit = spendingLimit();
  const { total, added } = await addSpending(most, limit).catch((cause) => {
    // Without a total there is no limit, so nothing is sent.
    throw new BudgetError("The spending total couldn't be updated", { cause });
  });
  if (!added) throw new BudgetError(`₹${total.toFixed(2)} of ₹${limit} is used, and this request could cost ₹${most.toFixed(2)}`, { limitReached: true });
  return async (actual) => {
    try {
      await addSpending(actual - most);
    } catch (error) {
      // The answer is already paid for. Too much stays counted, never too little.
      console.warn("The real cost of a request couldn't be recorded", { most, actual, error });
    }
  };
}
