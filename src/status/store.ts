import "server-only";
import { redis } from "../agent/redis";
import { todayFrom } from "../lib/money/dates";
import { PULSE_SCRIPT, RECORD_SCRIPT } from "./scripts";
import { DAYS_SHOWN, MINUTES_SHOWN, type Failure, type Pulse } from "./shared";

/** A tab that hasn't been heard from for this long isn't open any more. */
const TAB_SECONDS = 90;
const DAY_SECONDS = DAYS_SHOWN * 24 * 60 * 60;
export const MAX_FAILURES = 10;
/**
 * The most that is counted, so a stranger can't fill Redis or use up its free plan. The AI needs the same
 * database for its spending total. At worst these use 14,500 commands a day, and the plan has about 16,000.
 */
export const MAX_DAY = { pulses: 2_500, records: 1_500 };
const MAX_TABS = 200;
const MAX_PULSES_A_MINUTE = 120;

/** Numbers from a laptop or a preview never mix with the live site's. */
const prefix = () => `status:${process.env.VERCEL_ENV ?? "local"}`;
export const tabsKey = () => `${prefix()}:tabs`;
export const dayKey = (date: string) => `${prefix()}:day:${date}`;

export const minuteOf = (ms: number) => Math.floor(ms / 60_000);

/** Counting is optional. Without a database the app works the same, and the status page says why it is empty. */
export const connected = () => Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);

/** Once Redis says that a day or a minute is full, this server stops asking until it is over. */
const fullDay: { pulses?: string; records?: string } = {};
let fullMinute = 0;

export async function savePulse({ id, page, role, view }: Pulse): Promise<void> {
  const now = Date.now();
  const date = todayFrom(new Date(now));
  if (!connected() || fullDay.pulses === date || fullMinute === minuteOf(now)) return;
  const reply = await redis("EVAL", PULSE_SCRIPT, 2, tabsKey(), dayKey(date),
    Math.floor(now / 1_000), minuteOf(now), id, page, role, view ? 1 : 0,
    TAB_SECONDS, DAY_SECONDS, MINUTES_SHOWN, MAX_TABS, MAX_PULSES_A_MINUTE, MAX_DAY.pulses);
  if (reply === -1) {
    fullDay.pulses = date;
    console.warn("No more visits are counted today", { most: MAX_DAY.pulses });
  } else if (reply === 0) fullMinute = minuteOf(now);
}

export interface Use {
  sums: Record<string, number>;
  minute: Record<string, number>;
  failures: Failure[];
}

export async function saveUse(use: Use): Promise<void> {
  const now = Date.now();
  const date = todayFrom(new Date(now));
  if (fullDay.records === date) return;
  const reply = await redis("EVAL", RECORD_SCRIPT, 1, dayKey(date),
    minuteOf(now), DAY_SECONDS, MINUTES_SHOWN, MAX_DAY.records, MAX_FAILURES, JSON.stringify(use));
  if (reply === -1) {
    fullDay.records = date;
    console.warn("No more AI use is counted today", { most: MAX_DAY.records });
  }
}
