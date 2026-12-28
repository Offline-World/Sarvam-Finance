"use client";

import { useState } from "react";
import { SavingPlanner } from "../app/saving-planner";
import { useApp, type AppView } from "../app/use-app";
import { PriyaPitch } from "../savings/priya-pitch";
import { ShopSavings } from "../savings/shop-savings";

export function SavingsPage() {
  const view = useApp();
  return <Savings key={`${view.app.role}-${view.app.mode}-${view.language}`} view={view} />;
}

/** Priya first. What to choose from comes after she has told them, or at once for someone who has already chosen. */
function Savings({ view }: { view: AppView }) {
  const { app, t } = view;
  const [told, setTold] = useState(app.kept.length + app.ideas.length > 0);
  return (
    <div className="page savings">
      <PriyaPitch view={view} told={told} onTold={() => setTold(true)} />
      {told && (
        <section className="savings-options" aria-labelledby="savings-options">
          <h2 id="savings-options">{t("pitchOptions")}</h2>
          {app.role === "business" ? <ShopSavings view={view} /> : <SavingPlanner view={view} withIdeas />}
        </section>
      )}
    </div>
  );
}
