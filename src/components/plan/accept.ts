import { applyPlan, type PlanChange } from "@/lib/money/plans";
import { lastDay, type AppState } from "../app/store";

/** Make a plan the person's own. What was moved to goals before today stays as it was. */
export function acceptPlan(draft: AppState, change: PlanChange) {
  const { monthlySaving, savingDay } = draft.core;
  const fromCuts = draft.kept.reduce((sum, cut) => sum + cut.savedPerMonth, 0);
  draft.core = applyPlan(draft.core, change, fromCuts);
  const through = lastDay(draft);
  const before = draft.savingBefore ?? [];
  const same = draft.core.monthlySaving === monthlySaving && draft.core.savingDay === savingDay;
  // A second choice on the same day replaces the first, so what came before both is already kept.
  if (!same && before.at(-1)?.through !== through) draft.savingBefore = [...before, { through, monthlySaving, savingDay }];
}
