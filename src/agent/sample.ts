import { sampleState } from "../lib/money/sample";
import { validateMoneyState } from "../lib/money/validate";

export const demoDate = "2026-12-26";

export function createSampleSnapshot(date: string) {
  const state = sampleState(date);
  validateMoneyState(state);
  return state;
}
