import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { formatMoney } from "@/i18n";
import { checkDay } from "@/lib/money/dispatch";
import { plansFor } from "@/lib/money/week-plans";
import { Button } from "../app/ui";
import type { AppView } from "../app/use-app";
import { GoalChoice } from "./goal-choice";
import { PaymentChoice } from "./payment-choice";
import { PlanHead } from "./plan-layout";
import { WeekChoice } from "./week-choice";
import { wordsFor } from "./words";
import "./plan.css";

/** Two or three ready-made plans, worked out from the person's own numbers. */
export function PlanChoice({ view, onAddGoal }: { view: AppView; onAddGoal: () => void }) {
  const { state, app } = view;
  const found = useMemo(() => plansFor(state), [state]);
  if (!found) return app.role === "business" ? <AllPaid view={view} /> : <NoGoals view={view} onAddGoal={onAddGoal} />;
  if (found.kind === "goals") return <GoalChoice view={view} found={found} />;
  if (found.kind === "slowWeek") return <WeekChoice view={view} found={found} />;
  return <PaymentChoice view={view} found={found} />;
}

function NoGoals({ view, onAddGoal }: { view: AppView; onAddGoal: () => void }) {
  const { t } = view;
  return (
    <section id="choice" className="plan-choice">
      <PlanHead view={view} title={t("planAsk")} lead={t("planAskHelp")} priya={t("planSayGoal")} />
      <Button look="main" onClick={onAddGoal}>
        {t("addGoal")}
      </Button>
    </section>
  );
}

/** A shop with nothing short has no way to choose. It still sees what is left after the last payment. */
function AllPaid({ view }: { view: AppView }) {
  const { t, state } = view;
  const router = useRouter();
  const last = (state.dated ?? [])
    .filter((item) => item.direction === "out" && item.date > state.today)
    .reduce((latest, { date }) => (date > latest ? date : latest), "");
  const lead = last
    ? t("leftOnDay", { d: wordsFor(view).day(last), a: formatMoney(checkDay(state, last).left) })
    : t("planNoPayments");
  return (
    <section id="choice" className="plan-choice">
      <PlanHead view={view} title={t(last ? "planAllPaid" : "dispatch")} lead={lead} priya={t(last ? "planSayClear" : "planSayNoPayments")} />
      <Button look="main" onClick={() => router.push("/dispatch")}>
        {t("bizSeeOrder")}
      </Button>
    </section>
  );
}
