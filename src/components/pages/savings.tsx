"use client";

import { SavingPlanner } from "../app/saving-planner";
import { useApp } from "../app/use-app";

export function SavingsPage() {
  const view = useApp();
  if (!view) return null;
  return (
    <div className="page">
      <div className="page-head">
        <h1>{view.t("give")}</h1>
        <p className="lead">{view.t("giveHelp")}</p>
      </div>
      <SavingPlanner view={view} withIdeas />
    </div>
  );
}
