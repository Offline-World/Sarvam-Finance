import { z } from "zod";
import { formatDate, formatMoney, translate, type Language, type TextKey, type Values } from "@/i18n";
import { LANGUAGES } from "@/i18n/languages";

const amount = z.number().int().nonnegative().max(1e9);
const date = z.string().regex(/^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/);

/** Only numbers and dates, never the person's own words, so nobody can make Priya say something else. */
export const spokenRequest = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("offer"), language: z.enum(LANGUAGES), amount, less: z.boolean(), by: date }),
  z.strictObject({
    kind: z.literal("check"), language: z.enum(LANGUAGES), pay: amount, payday: z.number().int().min(1).max(31), balance: amount,
    rent: amount, emi: amount, daily: amount, goal: z.strictObject({ cost: amount, by: date }).nullable(), saving: amount, minimum: amount,
  }),
]);
export type SpokenRequest = z.infer<typeof spokenRequest>;

/** The sentences she says with the person's numbers in them. */
export function sentence(request: SpokenRequest): string {
  const { language } = request;
  const say = (key: TextKey, values?: Values) => translate(language as Language, key, values);
  const day = (value: string) => formatDate(value, language as Language);
  if (request.kind === "offer")
    return say(request.less ? "priyaOfferLess" : "priyaOffer", { a: formatMoney(request.amount), d: day(request.by) });
  const { pay, payday, balance, rent, emi, daily, goal, saving, minimum } = request;
  return [
    say("priyaSayPay", { a: formatMoney(pay), n: payday }),
    say("priyaSayBank", { a: formatMoney(balance) }),
    rent > 0 && say("priyaSayRent", { a: formatMoney(rent) }),
    emi > 0 && say("priyaSayEmi", { a: formatMoney(emi) }),
    // Said even when it is 0, because the plan would look too good without it.
    say("priyaSayDaily", { a: formatMoney(daily) }),
    goal && say("priyaSayGoal", { a: formatMoney(goal.cost), d: day(goal.by) }),
    saving > 0 && say("priyaSaySaving", { a: formatMoney(saving) }),
    say("priyaSayKeep", { a: formatMoney(minimum) }),
    say("priyaSayEnd"),
  ].filter(Boolean).join(" ");
}
