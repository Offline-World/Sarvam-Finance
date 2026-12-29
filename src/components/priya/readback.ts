import type { z } from "zod";
import { formatDate, formatMoney, translate, type Language, type TextKey, type Values } from "@/i18n";
import { sampleName } from "../app/sample-names";
import { SAVING_ITEMS, type SavingItem, type spokenRequest } from "./spoken-request";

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
  if (request.kind === "minus" || request.kind === "mean")
    return say(request.kind === "minus" ? "askMinus" : "priyaMean", { a: formatMoney(request.amount) });
  if (request.kind === "offer")
    return say(request.less ? "priyaOfferLess" : "priyaOffer", { a: formatMoney(request.amount), d: day(request.by) });
  const item = (id: SavingItem) => sampleName(SAVING_ITEMS[id], language as Language).toLowerCase();
  const all = (...parts: (string | false | null)[]) => parts.filter(Boolean).join(" ");
  if (request.kind === "nothing") return say("pitchNothing");
  if (request.kind === "cuts") {
    const { total, top, added, sooner } = request;
    if (total === 0) return say("pitchAdded", { a: formatMoney(added) });
    return all(
      say("pitchTotal", { a: formatMoney(total) }),
      request.item && say("pitchTop", { x: item(request.item), a: formatMoney(top) }),
      sooner && (sooner[0] === sooner[1] ? say("saveAllSooner", { n: sooner[0] }) : say("saveAllSoonerRange", { n: sooner[0], m: sooner[1] })),
      say("pitchYouChoose"),
    );
  }
  if (request.kind === "spending")
    return all(
      say("pitchSpend", { x: item(request.item), a: formatMoney(request.amount) }),
      say("pitchTenth", { a: formatMoney(request.keeps) }),
      say("pitchLowest", { a: formatMoney(request.low), b: formatMoney(request.before) }),
    );
  if (request.kind === "supplier")
    return all(
      say("pitchSupplier", { x: item(request.item), a: formatMoney(request.amount) }),
      say("pitchDiscount", { n: request.percent, a: formatMoney(request.keeps) }),
      say("pitchAfter", { a: formatMoney(request.left), b: formatMoney(request.before), d: day(request.on) }),
      request.short > 0 ? say("pitchShort", { a: formatMoney(request.short) }) : say("pitchSafe"),
    );
  if (request.kind === "checkShop") {
    const { staff, supplier, customer } = request;
    return all(
      say("priyaSayBank", { a: formatMoney(request.balance) }),
      staff && say("priyaSayStaff", { a: formatMoney(staff.amount), d: day(staff.on) }),
      supplier && say("priyaSaySupplier", { a: formatMoney(supplier.amount), d: day(supplier.on) }),
      customer && say("priyaSayCustomer", { a: formatMoney(customer.amount), d: day(customer.on) }),
      say("priyaSayKeep", { a: formatMoney(request.minimum) }),
      say("priyaSayEnd"),
    );
  }
  if (request.kind !== "check" && request.kind !== "checkRider")
    return say(request.kind === "change" ? "priyaSayChange" : "priyaSafeSaving", { a: formatMoney(request.from), b: formatMoney(request.to) });
  const { balance, rent, emi, minimum } = request;
  // A rider has no payday, and isn't asked about a goal.
  const { power, goal, saving } = request.kind === "check" ? request : { power: 0, goal: null, saving: 0 };
  const spending = SPENDING.filter((key) => request[key] > 0).map((key) => `${spendingName(key, language as Language)} ${formatMoney(request[key])}`);
  return [
    request.kind === "check" ? say("priyaSayPay", { a: formatMoney(request.pay), n: request.payday }) : say("priyaSayWeek", { a: formatMoney(request.week) }),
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
