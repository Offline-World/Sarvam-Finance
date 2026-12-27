import { useMemo } from "react";
import { plansFor } from "@/lib/money/week-plans";
import { Button } from "../app/ui";
import type { AppView } from "../app/use-app";
import { GoalChoice } from "./goal-choice";
import { PaymentChoice } from "./payment-choice";
import { WeekChoice } from "./week-choice";
import "./plan-choice.css";

/** Two or three ready-made plans, worked out from the person's own numbers. */
export function PlanChoice({ view, onAddGoal }: { view: AppView; onAddGoal: () => void }) {
  const { state, t } = view;
  const found = useMemo(() => plansFor(state), [state]);
  if (!found)
    return (
      <section id="choice" className="plan-choice">
        <div>
          <h1>{t("planAsk")}</h1>
          <p className="lead">{t("planAskHelp")}</p>
        </div>
        <Button look="main" onClick={onAddGoal}>
          {t("addGoal")}
        </Button>
      </section>
    );
  if (found.kind === "goals") return <GoalChoice view={view} found={found} />;
  if (found.kind === "slowWeek") return <WeekChoice view={view} found={found} />;
  return <PaymentChoice view={view} found={found} />;
}
