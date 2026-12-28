import { z } from "zod";
import { LANGUAGES } from "@/i18n/languages";

// Apart from readback.ts, so the browser gets the sentences without zod.
const amount = z.number().int().nonnegative().max(1e9);
const date = z.string().regex(/^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/);

/** Only numbers and dates, never the person's own words, so nobody can make Priya say something else. */
export const spokenRequest = z.discriminatedUnion("kind", [
  // Her questions that have no recording.
  z.strictObject({ kind: z.literal("tell"), language: z.enum(LANGUAGES) }),
  z.strictObject({ kind: z.literal("power"), language: z.enum(LANGUAGES) }),
  z.strictObject({ kind: z.literal("offer"), language: z.enum(LANGUAGES), amount, less: z.boolean(), by: date }),
  z.strictObject({ kind: z.enum(["change", "safer"]), language: z.enum(LANGUAGES), from: amount, to: amount }),
  z.strictObject({
    kind: z.literal("check"), language: z.enum(LANGUAGES), pay: amount, payday: z.number().int().min(1).max(31), balance: amount,
    rent: amount, power: amount, emi: amount, groceries: amount, transport: amount, eatingOut: amount, otherSpending: amount, goal: z.strictObject({ cost: amount, by: date }).nullable(), saving: amount, minimum: amount,
  }),
]);
