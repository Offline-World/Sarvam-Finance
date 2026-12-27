import "server-only";
import { todayFrom } from "../lib/money/dates";
import { SAMPLE_TODAY } from "../lib/money/sample";
import type { MoneyState } from "../lib/money/types";
import { validateMoneyState } from "../lib/money/validate";

const MAX_ROWS = 100;
const MAX_DATED_ROWS = 160;
const MAX_TEXT = 100;
export const MAX_AMOUNT = 1e12;

/** The numbers the browser is showing, checked before anything is worked out from them. Nothing is kept. */
export function readMoneyState(value: unknown): MoneyState {
  validateMoneyState(value);
  if (value.today > todayFrom(new Date()) && value.today !== SAMPLE_TODAY) throw new Error("today is in the future");
  const dated = value.dated ?? [];
  const dates = [value.today, ...dated.map((item) => item.date), ...value.recurring.map((item) => item.endsOn),
    ...value.goals.map((goal) => goal.wantedBy)];
  if (dates.some((date) => date !== undefined && date < "2000-01-01")) throw new Error("dates must be in 2000 or later");
  for (const [name, rows] of Object.entries({ recurring: value.recurring, dated, habits: value.habits, goals: value.goals })) {
    if (rows.length > (name === "dated" ? MAX_DATED_ROWS : MAX_ROWS)) throw new Error(`${name} has too many rows`);
    if (rows.some((row) => row.id.length > MAX_TEXT || row.name.length > MAX_TEXT)) throw new Error(`${name} has a name that is too long`);
  }
  const amounts = [
    value.balance, value.minimumBalance, value.monthlySaving, value.reserve.target, value.reserve.saved,
    ...value.recurring.map((item) => item.amount),
    ...dated.map((item) => item.amount),
    ...value.habits.map((habit) => habit.perDay),
    ...value.goals.flatMap((goal) => [goal.target, goal.saved, goal.share]),
  ];
  if (amounts.some((amount) => Math.abs(amount) > MAX_AMOUNT)) throw new Error("an amount is too large");
  return value;
}
