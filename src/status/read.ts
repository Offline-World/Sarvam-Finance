import "server-only";
import { z } from "zod";
import { BudgetError, tokenCost } from "../agent/live";
import { redis } from "../agent/redis";
import { addDays, todayFrom } from "../lib/money/dates";
import { SHOWN_ROLES } from "../lib/money/roles";
import { DAYS_SHOWN, MINUTES_SHOWN, PAGES, PAID_CALLS, type Counts, type ModelUse } from "./shared";
import { dayKey, MAX_DAY, MAX_FAILURES, minuteOf, tabsKey } from "./store";

/** The AI's spending total belongs to agent/spending.ts. This page only ever reads it. */
const SPEND_KEY = "sarvam-spend";

const numbers = z.record(z.string(), z.number());
const dayRecord = z.object({
  pulses: z.number().default(0),
  records: z.number().default(0),
  sums: numbers,
  minutes: z.record(z.string(), numbers),
  failures: z.array(z.object({ at: z.number(), what: z.string(), code: z.string() })).default([]),
});
const tabsRecord = z.object({ open: z.record(z.string(), z.tuple([z.number(), z.enum(PAGES), z.enum(SHOWN_ROLES)])) });
const reply = z.array(z.string().nullable()).length(2 + DAYS_SHOWN);

type DayRecord = z.infer<typeof dayRecord>;
const EMPTY: DayRecord = { pulses: 0, records: 0, sums: {}, minutes: {}, failures: [] };

/** Everything on the page in one MGET, which Upstash bills as one command. */
export async function readCounts(): Promise<Counts> {
  const now = Date.now();
  const today = todayFrom(new Date(now));
  const dates = Array.from({ length: DAYS_SHOWN }, (_, i) => addDays(today, i + 1 - DAYS_SHOWN));
  const [tabsText, spendText, ...dayTexts] = reply.parse(await redis("MGET", tabsKey(), SPEND_KEY, ...dates.map(dayKey)));
  // A record that can't be read is an error. Showing zero instead would look like a quiet day.
  const days = dayTexts.map((text) => (text === null ? EMPTY : dayRecord.parse(JSON.parse(text))));
  const open = tabsText === null ? [] : Object.values(tabsRecord.parse(JSON.parse(tabsText)).open).filter(([until]) => until * 1_000 > now);
  const day = days[days.length - 1];
  const sum = (name: string) => day.sums[name] ?? 0;
  const sumAllDays = (name: string) => days.reduce((total, { sums }) => total + (sums[name] ?? 0), 0);

  return {
    open: open.length,
    tabs: PAGES.flatMap((page) => SHOWN_ROLES.map((role) => ({ page, role, tabs: open.filter((tab) => tab[1] === page && tab[2] === role).length })))
      .filter(({ tabs }) => tabs > 0),
    viewsByPage: Object.fromEntries(PAGES.map((page) => [page, sum(`views:${page}`)])),
    minutes: readMinutes(days.slice(-2).map(({ minutes }) => minutes), minuteOf(now)),
    days: days.map(({ sums }, i) => ({ date: dates[i], views: sums.views ?? 0, asked: sums.asked ?? 0 })),
    questions: { asked: sum("asked"), answered: sum("answered"), failed: sum("failed"), stopped: sum("stopped"), saved: sum("saved") },
    models: modelNames(days).map((model): ModelUse => ({
      model,
      answered: sum(`${model}:ok`),
      failed: sum(`${model}:failed`),
      input: sum(`${model}:in`),
      output: sum(`${model}:out`),
      rupees: costOf(model, sum(`${model}:in`), sum(`${model}:out`)),
      tokensAllDays: sumAllDays(`${model}:in`) + sumAllDays(`${model}:out`),
    })),
    calls: PAID_CALLS.map((call) => ({
      call,
      answered: sum(`${call}:ok`),
      failed: sum(`${call}:failed`),
      seconds: sum(`${call}:ok`) ? sum(`${call}:ms`) / sum(`${call}:ok`) / 1_000 : null,
      allDays: sumAllDays(`${call}:ok`) + sumAllDays(`${call}:failed`),
    })),
    failures: days.flatMap(({ failures }) => failures).sort((a, b) => b.at - a.at).slice(0, MAX_FAILURES),
    spent: spendText === null ? null : z.coerce.number().min(0).parse(spendText),
    full: { visits: day.pulses >= MAX_DAY.pulses, ai: day.records >= MAX_DAY.records },
  };
}

/** Just after midnight, part of the last hour is in yesterday's record. */
function readMinutes(records: Record<string, Record<string, number>>[], now: number): Counts["minutes"] {
  return Array.from({ length: MINUTES_SHOWN }, (_, i) => {
    const minute = now + i + 1 - MINUTES_SHOWN;
    const sum = (name: string) => records.reduce((total, record) => total + (record[minute]?.[name] ?? 0), 0);
    return { at: minute * 60_000, views: sum("views"), asked: sum("asked"), seconds: sum("timed") ? sum("ms") / sum("timed") / 1_000 : null };
  });
}

function modelNames(days: DayRecord[]): string[] {
  const calls = days.flatMap(({ sums }) => Object.keys(sums)).flatMap((name) => /^(.+):(?:ok|failed)$/.exec(name)?.[1] ?? []);
  return [...new Set(calls)].filter((call) => !(PAID_CALLS as readonly string[]).includes(call)).sort();
}

function costOf(model: string, input: number, output: number): number | null {
  try {
    return tokenCost(model, input, output);
  } catch (error) {
    if (error instanceof BudgetError) return null;
    throw error;
  }
}
