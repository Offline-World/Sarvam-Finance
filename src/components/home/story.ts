import type { Language } from "@/i18n";
import { addDays, monthlyDates, type ISODate } from "@/lib/money/dates";
import { DAYS_PER_MONTH } from "@/lib/money/savings";
import { PHONE_PRICE, yearAfterPhone } from "./board-rows";
import { dateOf, HIM, lowestDay, YEARS } from "./his-year";

/**
 * His film, one file for each language, 16:9 and landscape. Add a language here once its file is in public/story.
 * Every other language plays the English one, and says so. `story-te.mp4` is an older film, so it isn't used.
 */
export const FILMS: Partial<Record<Language, { src: string; seconds: number }>> = {
  en: { src: "/story/story-en.mp4", seconds: 119 },
};

/** He buys the phone the day after his next salary, when he looks able to afford it. */
export const STORY_PHONE_ON: ISODate = addDays(
  monthlyDates(HIM.today, addDays(HIM.today, 31), HIM.recurring.find(({ id }) => id === "salary")!.day)[0], 1);

/** What the story says, worked out from his plan. */
export function storyFacts() {
  const lows = yearAfterPhone(HIM, STORY_PHONE_ON);
  const day = lowestDay(lows);
  return { price: PHONE_PRICE, boughtOn: STORY_PHONE_ON, lowest: lows[day], lowestOn: dateOf(day), waitUntil: YEARS.waits.phoneOn };
}

const bill = (id: string) => HIM.recurring.find((item) => item.id === id)!;
const eatingOut = HIM.habits.find((item) => item.id === "eating-out")!;
/** Where his money goes, on the tags beside him. */
export const TAGS = [
  { name: bill("rent").name, amount: bill("rent").amount },
  { name: bill("bike-emi").name, amount: bill("bike-emi").amount },
  { name: eatingOut.name, amount: Math.round(eatingOut.perDay * DAYS_PER_MONTH) },
];
