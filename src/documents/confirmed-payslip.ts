import { z } from "zod";
import { FIGURES } from "./payslip-figures";

// Apart from payslip-figures.ts, so the browser reads the figures without zod.
/** A payslip or tax return the person has checked. The browser sends it with each question, because nothing is stored on the server. */
export const confirmedPayslip = z.strictObject({
  id: z.string().min(1).max(100),
  title: z.string().trim().min(1).max(200),
  /** The month it pays for, when known: "2026-11". */
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  /** The financial year of a tax return: "2025-26". */
  year: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  figures: z.partialRecord(z.enum(FIGURES), z.number().nonnegative().max(1e12)),
});
