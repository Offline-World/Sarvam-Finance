"use client";

import { useState } from "react";
import type { Editing } from "../app/plan-editor";
import { Icon } from "../app/ui";
import { useApp, type AppView } from "../app/use-app";
import { Connector } from "../plan/connector";
import { Numbers } from "../plan/numbers";
import { PlanChoice } from "../plan/plan-choice";
import { AskPriya } from "../priya/start";

export function PlanPage() {
  return <Plan view={useApp()} />;
}

/** One question, the ways to answer it, and the numbers it all comes from. */
function Plan({ view }: { view: AppView }) {
  const { app, t } = view;
  const [editing, setEditing] = useState<Editing | null>(null);
  return (
    <div className="page plan">
      <AskPriya view={view} />
      <PlanChoice key={`${app.role}-${app.mode}`} view={view} onAddGoal={() => setEditing({ kind: "goal" })} />
      <Numbers view={view} editing={editing} onEdit={setEditing} />
      {app.mode === "sample" && (
        <details className="plan-agents">
          <summary>
            {t("planAgents")}
            <Icon name="next" size={20} />
          </summary>
          <Connector key={app.role} view={view} />
        </details>
      )}
    </div>
  );
}
