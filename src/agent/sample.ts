import { SAMPLE_TODAY, sampleState } from "../lib/money/sample";
import { validateMoneyState } from "../lib/money/validate";

export function createSampleSnapshot() {
  const state = sampleState(SAMPLE_TODAY);
  validateMoneyState(state);
  return state;
}
