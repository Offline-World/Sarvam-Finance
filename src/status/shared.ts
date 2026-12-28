import type { ShownRole } from "@/lib/money/roles";

/** What the counting and the private status page have in common. Nothing here is secret. */

/** The only page names that are ever counted. */
export const PAGES = ["home", "today", "ask", "savings", "papers", "plan", "dispatch", "privacy", "terms"] as const;
export type CountedPage = (typeof PAGES)[number];

/** How often an open tab says it is still there. Each time costs three Redis commands, and the free plan has 500,000 a month. */
export const PULSE_MS = 60_000;

/** Everything one tab ever sends. The ID is random, made in memory, and gone when the page is closed or loaded again. */
export interface Pulse {
  id: string;
  page: CountedPage;
  role: ShownRole;
  /** True once for each page opened, false for "still open". */
  view: boolean;
}

export const MINUTES_SHOWN = 60;
export const DAYS_SHOWN = 14;

export interface Check {
  ok: boolean;
  ms: number;
  /** When it was checked, in milliseconds. */
  at: number;
  /** One plain sentence. */
  detail: string;
}

export interface MinuteCount {
  /** The start of the minute, in milliseconds. */
  at: number;
  views: number;
  asked: number;
  /** The average wait for the questions the AI answered. Null when it answered none. */
  seconds: number | null;
}

export interface DayCount {
  date: string;
  views: number;
  asked: number;
}

export interface ModelUse {
  model: string;
  answered: number;
  failed: number;
  input: number;
  output: number;
  /** Today's tokens at today's price, with GST. Null when no price is recorded. */
  rupees: number | null;
  /** Input and output together, for all the days shown. */
  tokensAllDays: number;
}

export interface CallUse {
  call: PaidCall;
  answered: number;
  failed: number;
  seconds: number | null;
  allDays: number;
}

export interface Failure {
  at: number;
  /** A question, a model or a kind of call. */
  what: string;
  /** Never the message, which could hold something a person wrote. */
  code: string;
}

export interface Counts {
  open: number;
  tabs: { page: CountedPage; role: ShownRole; tabs: number }[];
  viewsByPage: Partial<Record<CountedPage, number>>;
  minutes: MinuteCount[];
  days: DayCount[];
  questions: { asked: number; answered: number; failed: number; stopped: number; saved: number };
  models: ModelUse[];
  calls: CallUse[];
  failures: Failure[];
  /** Null when the total is missing, and then no paid AI call is allowed either. */
  spent: number | null;
  /** The day's most was reached, so later visits or AI calls today aren't in the figures. */
  full: { visits: boolean; ai: boolean };
}

export interface Status {
  site: { deployment: string | null; region: string | null; environment: string | null; commit: string | null; time: number };
  live: boolean;
  limit: number;
  checks: { redis: Check; mcp: Check };
  /** Null when Redis can't be read. The Redis check says why. */
  counts: Counts | null;
}

/** Paid Sarvam calls that aren't counted in tokens. */
export const PAID_CALLS = ["listen", "speak", "translate", "document"] as const;
export type PaidCall = (typeof PAID_CALLS)[number];
