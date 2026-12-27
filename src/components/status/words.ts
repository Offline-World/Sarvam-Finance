import type { ShownRole } from "@/lib/money/roles";
import type { CountedPage, PaidCall } from "@/status/shared";

/** English only, because one person reads this page. It stays out of the translated text on purpose. */

export const PAGE_NAMES: Record<CountedPage, string> = {
  home: "Front page", today: "Today", ask: "Ask", savings: "Savings", papers: "Papers",
  plan: "Plan", dispatch: "Dispatch", privacy: "Privacy", terms: "Terms",
};
export const ROLE_NAMES: Record<ShownRole, string> = { me: "Me", delivery: "Delivery", business: "Business" };
export const CALL_NAMES: Record<PaidCall, string> = {
  listen: "Speech to text", speak: "Read aloud", translate: "Translation", document: "Papers read",
};

const REASONS: Record<string, string> = {
  timeout: "Took too long",
  no_answer: "No answer from Sarvam",
  budget_reached: "The spending limit was reached",
  model_unavailable: "No model could answer",
  calculation_failed: "A problem in our own code",
  http_429: "Sarvam was too busy",
  http_402: "Sarvam credit has run out",
  http_403: "Sarvam refused the key",
  other: "Something else. The server log has it",
};
export const reasonFor = (code: string) => REASONS[code] ?? (code.startsWith("http_") ? "Sarvam answered with an error" : "Unknown code");

export const nameOf = (what: string) => (what === "question" ? "A question" : CALL_NAMES[what as PaidCall] ?? what);

const IN_INDIA = { timeZone: "Asia/Kolkata" };
const clock = new Intl.DateTimeFormat("en-GB", { ...IN_INDIA, hour: "2-digit", minute: "2-digit" });
const clockSeconds = new Intl.DateTimeFormat("en-GB", { ...IN_INDIA, hour: "2-digit", minute: "2-digit", second: "2-digit" });
const dayAndClock = new Intl.DateTimeFormat("en-GB", { ...IN_INDIA, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const day = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" });
const whole = new Intl.NumberFormat("en-IN");

export const timeOf = (ms: number) => clock.format(ms);
export const exactTimeOf = (ms: number) => clockSeconds.format(ms);
export const whenOf = (ms: number) => dayAndClock.format(ms);
export const dayOf = (date: string) => day.format(new Date(date));
export const count = (value: number) => whole.format(value);
export const rupees = (value: number) => `₹${value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const seconds = (value: number) => `${value.toFixed(1)} s`;
export const plural = (value: number, one: string, many = `${one}s`) => `${count(value)} ${value === 1 ? one : many}`;

/** "3 seconds ago", for figures that should never be older than a minute or so. */
export function ago(ms: number): string {
  const passed = Math.max(0, Math.round(ms / 1_000));
  if (passed < 2) return "just now";
  if (passed < 60) return `${plural(passed, "second")} ago`;
  const minutes = Math.floor(passed / 60);
  return minutes < 60 ? `${plural(minutes, "minute")} ago` : `${plural(Math.floor(minutes / 60), "hour")} ago`;
}
