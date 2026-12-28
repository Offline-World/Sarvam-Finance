"use client";

import { possibleCuts } from "@/lib/money/savings";
import { spendingItems } from "../app/plan";
import { SavingPlanner } from "../app/saving-planner";
import { useApp } from "../app/use-app";

export function SavingsPage() {
  const view = useApp();
  const { app, state } = view;
  const canCut = app.kept.length + app.ideas.length + possibleCuts(state).length > 0;
  return (
    <div className="page savings">
      <div className="page-head">
        <h1>{view.t("saveTitle")}</h1>
        {(canCut || spendingItems(state).length > 0) && <p className="lead">{view.t(canCut ? "saveLead" : "saveLeadSpending")}</p>}
      </div>
      <SavingPlanner key={`${app.role}-${app.mode}`} view={view} withIdeas />
    </div>
  );
}
