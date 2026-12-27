import { LANGUAGES } from "../i18n/languages";

/**
 * "Your car comes 31 days sooner" is checked against the car and the cut the answer is about.
 * The amount check can't do it: it skips small numbers, and 31 may be right for another goal.
 */
const DAY_COUNT = /(\d+)[\s-]*(?:days?\b|दिन|दिवस|రోజు|நாள்|நாட்|ದಿನ|ദിവസ|দিন|દિવસ|ਦਿਨ|ଦିନ)/giu;
/** Ends of a sentence, and of the smaller parts that usually speak of one goal. */
const SENTENCE = /[.!?।]+(?=\s|$)/gu;
const CLAUSE = /[.!?।;,]+(?=\s|$)|\s(?:and|but|while)\s/gu;
/** Words in a name that say nothing about which one is meant. */
const COMMON = new Set(["new", "out", "down", "payment", "goal", "the", "and", "for"]);

/** Words that say a count holds for every goal. */
const EVERY_GOAL = /\bboth\b|\bgoals\b|\beach goal\b|दोनों|రెండూ|రెండు (?:లక్ష్య|టార్గెట్)/iu;
/** Before a count that is only a limit or one end of a range. */
const BOUND = /(?:up to|at most|at least|as much as|\d\s*(?:to|-|–))\s*$/iu;
const MONTHS = LANGUAGES.flatMap((language) =>
  (["long", "short"] as const).flatMap((month) => {
    const format = new Intl.DateTimeFormat(`${language}-IN`, { month, timeZone: "UTC" });
    return Array.from({ length: 12 }, (_, i) => format.format(Date.UTC(2027, i, 15)).replace(/[.॰]$/u, ""));
  }));
/** A month, perhaps with a day, just before a number: "జనవరి 1 రోజు" is a date, not "1 day". */
const AFTER_MONTH = new RegExp(`(?<![\\p{L}\\p{M}])(?:${MONTHS.join("|")})[.॰]?\\s*(?:\\d{1,2},?\\s*)?$`, "iu");

interface Delay {
  goal?: string;
  cut?: string;
  days: number;
}

interface Mention {
  name: string;
  at: number;
}

/** Every day count a tool gave, with the goal and the cut it belongs to. */
function delaysIn(value: unknown, cut?: string): Delay[] {
  if (!value || typeof value !== "object") return [];
  if (Array.isArray(value)) return value.flatMap((item) => delaysIn(item, cut));
  const item = value as { name?: unknown; cut?: { name?: unknown }; days?: unknown; daysSooner?: unknown };
  const about = typeof item.cut?.name === "string" ? item.cut.name : cut;
  const days = item.days ?? item.daysSooner;
  if (typeof days === "number") return [{ goal: typeof item.name === "string" ? item.name : undefined, cut: about, days: Math.abs(days) }];
  return Object.values(value).flatMap((child) => delaysIn(child, about));
}

/** Where each name is spoken of. One telling word is enough: "the car goal" means "Car down payment". */
export function mentions(text: string, names: string[]): Mention[] {
  const words = new Map(names.map((name) => [name, name.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter((word) => word.length > 2 && !COMMON.has(word))]));
  return names.flatMap((name) =>
    words.get(name)!
      .filter((word) => names.every((other) => other === name || !words.get(other)!.includes(word)))
      // Indian languages add endings to a name, so only Latin letters may not follow it.
      .flatMap((word) => [...text.matchAll(new RegExp(`(?<![\\p{L}\\p{M}])${word}(?![a-z])`, "giu"))])
      .map(({ index }) => ({ name, at: index })));
}

/** The start and end of the part of the text around a position. */
function around(text: string, at: number, breaks: RegExp): [number, number] {
  let start = 0;
  for (const { index, 0: found } of text.matchAll(breaks)) {
    if (index >= at) return [start, index];
    start = index + found.length;
  }
  return [start, text.length];
}

/** Day counts that no tool gave for what the answer is speaking of. `text` has plain digits. */
export function wrongDayClaims(text: string, sources: unknown[]): string[] {
  const delays = delaysIn(sources);
  // The person's own day counts may be repeated back to them.
  const said = new Set(sources.flatMap((source) => (typeof source === "string" ? [...source.matchAll(DAY_COUNT)].map((match) => Number(match[1])) : [])));
  const named = (key: "goal" | "cut") => [...new Set(delays.flatMap((delay) => delay[key] ?? []))];
  const goals = mentions(text, named("goal"));
  const cuts = mentions(text, named("cut")).sort((a, b) => a.at - b.at);

  return [...text.matchAll(DAY_COUNT)].filter(({ index, 1: count }) => {
    const before = text.slice(0, index);
    if (AFTER_MONTH.test(before) || said.has(Number(count))) return false;
    const [from, to] = around(text, index, CLAUSE);
    const spoken = new Set(goals.filter(({ at }) => at >= from && at < to).map(({ name }) => name));
    const [start, end] = around(text, index, SENTENCE);
    const inSentence = cuts.filter(({ at }) => at >= start && at < end);
    const cut = inSentence.findLast(({ at }) => at < index) ?? inSentence[0] ?? cuts.findLast(({ at }) => at < index);

    const right = (goal?: string, ofCut?: string) =>
      delays.some((delay) => delay.days === Number(count) && (!goal || delay.goal === goal) && (!ofCut || delay.cut === ofCut));
    // "Both by 31 days" names no goal, so it has to be true of each one, for every cut spoken of.
    if (spoken.size === 0 && EVERY_GOAL.test(text.slice(start, end)) && !BOUND.test(before)) {
      const about = inSentence.length ? [...new Set(inSentence.map(({ name }) => name))] : [cut?.name];
      return !about.every((ofCut) => named("goal").every((goal) => right(goal, ofCut)));
    }

    let allowed = delays;
    // With no goal or with two, there's no telling which count goes with which.
    if (spoken.size === 1) {
      allowed = allowed.filter(({ goal }) => goal && spoken.has(goal));
      const ofCut = allowed.filter((delay) => delay.cut === cut?.name);
      if (ofCut.length) allowed = ofCut;
    }
    return !allowed.some(({ days }) => days === Number(count));
  }).map(([claim]) => claim);
}
