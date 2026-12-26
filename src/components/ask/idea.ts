import type { SpendingItem } from "../app/plan";
import { normalise, readExpense } from "./understand";

export type Period = "day" | "week" | "month" | "year";
export const periods: Period[] = ["day", "week", "month", "year"];

export interface IdeaDraft {
  text: string;
  name: string;
  /** Text as typed, so an empty or half-typed amount is allowed. */
  amount: string;
  period: Period;
  itemId: string;
}

export function perMonth(amount: number, period: Period): number {
  return { day: (amount * 365) / 12, week: (amount * 365) / 84, month: amount, year: amount / 12 }[period];
}

const billWords: [string, RegExp][] = [
  ["streaming", /netflix|spotify|prime|hotstar|subscription|streaming|ott\b/],
  ["power-internet", /electric|power|internet|wi-?fi|broadband|\bac\b/],
  ["phone", /phone|recharge|mobile|sim\b/],
  ["gym", /\bgym\b|fitness/],
  ["rent", /\brent\b|flat\b|room\b/],
  ["bike-emi", /\bemi\b|bike/],
  ["parents", /parents/],
];
const eatingOut =
  /cook|eat(ing)? out|coffee|tea\b|snack|swiggy|zomato|restaurant|lunch|dinner|biryani|order(ing)? (in|food)|food/;
const commonWords = new Set(["money", "plan", "fixed", "bills", "apps"]);
const timesWords: Record<string, number> = { once: 1, twice: 2, thrice: 3 };

function readPeriod(text: string): Period {
  if (/\bday\b|daily|\bdays\b/.test(text)) return "day";
  if (/week/.test(text)) return "week";
  return /year|annual/.test(text) ? "year" : "month";
}

function readItem(text: string, items: SpendingItem[]): string {
  const has = (id: string) => items.some((item) => item.id === id);
  const named = items.find((item) =>
    item.name
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .some((word) => word.length > 3 && !commonWords.has(word) && text.includes(word)),
  );
  if (named) return named.id;
  const bill = billWords.find(([id, pattern]) => pattern.test(text) && has(id));
  if (bill) return bill[0];
  const category = eatingOut.test(text) ? "eating-out" : readExpense(text, "2026-01-01").category;
  if (has(category)) return category;
  return category !== "other" && has("daily") ? "daily" : "";
}

/** Reads "skip coffee, 60 a day". Anything unclear is left empty, so the form asks for it. */
export function readIdea(text: string, items: SpendingItem[]): IdeaDraft {
  let rest = normalise(text.replace(/₹|\brs\.?\s*/gi, " "));
  let times = 1;
  const often = /\b(once|twice|thrice|(\d+) times?)\b/.exec(rest);
  if (often) {
    times = often[2] ? Number(often[2]) : timesWords[often[1]];
    rest = rest.replace(often[0], " ");
  }
  const change = /from (\d+(?:\.\d+)?) to (\d+(?:\.\d+)?)/.exec(rest);
  const numbers = [...rest.matchAll(/\d+(?:\.\d+)?/g)].map(([n]) => Number(n));
  const amount = change ? Math.max(0, Number(change[1]) - Number(change[2])) : Math.max(0, ...numbers);
  const name =
    text
      .replace(
        /[,;:]?\s*(save\s*)?(₹|rs\.?)?\s*\d[\d,.]*\s*(k|lakh)?\s*(rupees)?\s*(a|per|each|every)?\s*(day|week|month|year|time)?s?\s*$/i,
        "",
      )
      .trim()
      .slice(0, 50) || text.trim().slice(0, 50);
  return {
    text,
    name: name.charAt(0).toUpperCase() + name.slice(1),
    amount: amount ? String(Math.round(amount * times)) : "",
    period: readPeriod(rest),
    itemId: readItem(rest, items),
  };
}
