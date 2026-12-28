import type { z } from "zod";
import { formatDate, formatMoney, translate, type Language, type TextKey, type Values } from "@/i18n";
import { sampleName } from "../app/sample-names";
import type { spokenRequest } from "./spoken-request";

/** Everyday spending, each asked on its own. */
export const SPENDING = ["groceries", "transport", "eatingOut", "otherSpending"] as const;
const CATEGORY = { groceries: "Groceries", transport: "Transport", eatingOut: "Eating out" } as const;
export const spendingName = (key: (typeof SPENDING)[number], language: Language) =>
  key === "otherSpending" ? translate(language, "other") : sampleName(CATEGORY[key], language);

export type SpokenRequest = z.infer<typeof spokenRequest>;

/** The sentences she says with the person's numbers in them. */
export function sentence(request: SpokenRequest): string {
  const { language } = request;
  const say = (key: TextKey, values?: Values) => translate(language as Language, key, values);
  const day = (value: string) => formatDate(value, language as Language);
  if (request.kind === "tell") return say("priyaTell");
  if (request.kind === "power") return say("priyaQPower");
  if (request.kind === "offer")
    return say(request.less ? "priyaOfferLess" : "priyaOffer", { a: formatMoney(request.amount), d: day(request.by) });
  if (request.kind !== "check")
    return say(request.kind === "change" ? "priyaSayChange" : "priyaSafeSaving", { a: formatMoney(request.from), b: formatMoney(request.to) });
  const { pay, payday, balance, rent, power, emi, goal, saving, minimum } = request;
  const spending = SPENDING.filter((key) => request[key] > 0).map((key) => `${spendingName(key, language as Language)} ${formatMoney(request[key])}`);
  return [
    say("priyaSayPay", { a: formatMoney(pay), n: payday }),
    say("priyaSayBank", { a: formatMoney(balance) }),
    rent > 0 && say("priyaSayRent", { a: formatMoney(rent) }),
    power > 0 && say("priyaSayPower", { a: formatMoney(power) }),
    emi > 0 && say("priyaSayEmi", { a: formatMoney(emi) }),
    // Said even when there is none, because the plan would look too good without it.
    spending.length > 0 ? say("priyaSaySpending", { x: spending.join(", ") }) : say("priyaSayNoSpending"),
    goal && say("priyaSayGoal", { a: formatMoney(goal.cost), d: day(goal.by) }),
    saving > 0 && say("priyaSaySaving", { a: formatMoney(saving) }),
    say("priyaSayKeep", { a: formatMoney(minimum) }),
    say("priyaSayEnd"),
  ].filter(Boolean).join(" ");
}
