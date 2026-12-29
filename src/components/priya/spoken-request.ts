import { z } from "zod";
import { LANGUAGES } from "@/i18n/languages";

// Apart from readback.ts, so the browser gets the sentences without zod.
const amount = z.number().int().nonnegative().max(1e9);
const date = z.string().regex(/^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/);

/** What a saving can be about. Only these are said by name, because anything else is the person's own word for it. */
export const SAVING_ITEMS = {
  groceries: "Groceries", "eating-out": "Eating out", transport: "Transport", shopping: "Shopping", gym: "Gym", streaming: "Streaming apps",
  phone: "Phone plan", "power-internet": "Electricity and internet", "fuel-food": "Fuel and food", advance: "Supplier advance",
} as const;
export type SavingItem = keyof typeof SAVING_ITEMS;
export const isSavingItem = (id: string): id is SavingItem => Object.hasOwn(SAVING_ITEMS, id);
const item = z.enum(Object.keys(SAVING_ITEMS) as [SavingItem, ...SavingItem[]]);
/** A balance, which can be below zero. */
const left = z.number().int().min(-1e9).max(1e9);
/** An amount and its date, or null when there is none. */
const payment = z.strictObject({ amount, on: date }).nullable();
const days = z.number().int().min(1).max(100_000);

/** Only numbers and dates, never the person's own words, so nobody can make Priya say something else. */
export const spokenRequest = z.discriminatedUnion("kind", [
  // Her questions that have no recording.
  z.strictObject({ kind: z.literal("tell"), language: z.enum(LANGUAGES) }),
  z.strictObject({ kind: z.literal("power"), language: z.enum(LANGUAGES) }),
  z.strictObject({ kind: z.literal("minus"), language: z.enum(LANGUAGES), amount }),
  z.strictObject({ kind: z.literal("mean"), language: z.enum(LANGUAGES), amount }),
  z.strictObject({ kind: z.literal("offer"), language: z.enum(LANGUAGES), amount, less: z.boolean(), by: date }),
  z.strictObject({ kind: z.enum(["change", "safer"]), language: z.enum(LANGUAGES), from: amount, to: amount }),
  // What they could save, on Savings.
  z.strictObject({
    kind: z.literal("cuts"), language: z.enum(LANGUAGES), total: amount, item: item.nullable(), top: amount, added: amount,
    /** The fewest and most days sooner a goal comes. */
    sooner: z.tuple([days, days]).nullable(),
  }),
  z.strictObject({ kind: z.literal("spending"), language: z.enum(LANGUAGES), item, amount, keeps: amount, low: left, before: left }),
  z.strictObject({
    kind: z.literal("supplier"), language: z.enum(LANGUAGES), item, amount, percent: z.number().int().min(1).max(100), keeps: amount,
    on: date, left, before: left, short: amount,
  }),
  z.strictObject({ kind: z.literal("nothing"), language: z.enum(LANGUAGES) }),
  z.strictObject({
    kind: z.literal("checkRider"), language: z.enum(LANGUAGES), week: amount, balance: amount, rent: amount, emi: amount,
    groceries: amount, transport: amount, eatingOut: amount, otherSpending: amount, minimum: amount,
  }),
  z.strictObject({
    kind: z.literal("checkShop"), language: z.enum(LANGUAGES), balance: amount, minimum: amount,
    staff: payment, supplier: payment, customer: payment,
  }),
  z.strictObject({
    kind: z.literal("check"), language: z.enum(LANGUAGES), pay: amount, payday: z.number().int().min(1).max(31), balance: amount,
    rent: amount, power: amount, emi: amount, groceries: amount, transport: amount, eatingOut: amount, otherSpending: amount, goal: z.strictObject({ cost: amount, by: date }).nullable(), saving: amount, minimum: amount,
  }),
]);
