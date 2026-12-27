import { useRouter } from "next/navigation";
import { formatMoney } from "@/i18n";
import { addDays } from "@/lib/money/dates";
import { missingPapers } from "@/lib/money/orders";
import type { PaymentPlan, PaymentPlans } from "@/lib/money/week-plans";
import { BigAmount, Button, Icon, Safety } from "../app/ui";
import type { AppView } from "../app/use-app";
import { DispatchBoard } from "../dispatch/board";
import { paperNames } from "../dispatch/order";
import { dispatchRows } from "../dispatch/rows";
import { lettersFor } from "./plan-line";
import { PlanFacts, PlanLayout, usePick } from "./plan-layout";

/** Room at both ends of the line. More would push payments a day apart into each other. */
const DAYS_AROUND = 1;

/** Who gets paid on which day. Nothing is saved here: Dispatch is where a change is tried. */
export function PaymentChoice({ view, found }: { view: AppView; found: PaymentPlans }) {
  const { t, app, date, state } = view;
  const router = useRouter();
  const { plans, last, movable, buyer, laterOn } = found;
  const [plan, pick] = usePick(found);
  const stops = [movable, last, buyer].filter((item) => item !== null);
  const letters = lettersFor(stops.map(({ name }) => name));
  const letterOf = (id: string) => letters[stops.findIndex((stop) => stop.id === id)];
  const shortDate = (day: string) => date(day, { day: "numeric", month: "short" });
  // All of it is a few weeks away, so the year would only add length.
  const dayName = (day: string) => date(day, { day: "numeric", month: "long" });
  const from = addDays(movable?.date ?? last.date, -DAYS_AROUND);

  const nameOf = ({ id }: PaymentPlan) => {
    if (id === "now" || !movable) return t("planNow");
    return id === "parts" ? t("planParts", { n: movable.name }) : t("planAfter", { n: movable.name, b: buyer!.name });
  };
  const rows = plans.map((one) => {
    const left = t(one.payday.left < 0 ? "planBelowAfter" : "planLeftAfter", { a: formatMoney(Math.abs(one.payday.left)), n: last.name });
    return {
      id: one.id,
      name: nameOf(one),
      details: [
        ...one.pays.map((pay) => t("planPays", { a: formatMoney(pay.amount), d: dayName(pay.date) })),
        ...(one.safe ? [left] : []),
      ],
      trouble: one.safe ? [] : [left],
      marks: [
        ...(movable ? one.pays.map((pay) => ({ id: `pay-${pay.date}`, date: pay.date, letter: letterOf(movable.id) })) : []),
        { id: last.id, date: last.date, letter: letterOf(last.id) },
        ...(buyer ? [{ id: buyer.id, date: buyer.date, letter: letterOf(buyer.id), trouble: buyer.held }] : []),
      ],
    };
  });

  const { payday, safe, later } = plan;
  const minimum = formatMoney(state.minimumBalance);
  const verdict = safe ? t("dayClear", { m: minimum }) : t("dayShort", { a: formatMoney(payday.short), m: minimum });
  const missing = app.orders.filter((order) => order.paymentId === buyer?.id).flatMap(missingPapers);
  const openDispatch = () => router.push("/dispatch");
  return (
    <PlanLayout
      view={view}
      title={t("planPayTitle", { d: date(last.date, { weekday: "long" }) })}
      help={t("planPayHelp")}
      rows={rows}
      chosen={plan.id}
      onPick={pick}
      scale={{
        from: from > state.today ? from : state.today,
        to: addDays(laterOn ?? last.date, DAYS_AROUND),
        ticks: [last, ...(buyer ? [buyer] : [])].map((item) => ({ date: item.date, label: shortDate(item.date) })),
      }}
      legend={stops.map(({ name }, i) => ({ letter: letters[i], name }))}
      say={[t("planLeftAfter", { a: formatMoney(payday.left), n: last.name }), verdict].join(". ")}
      result={
        <>
          <div>
            <p className="plan-about">{t("leftOn", { d: dayName(payday.date) })}</p>
            <BigAmount amount={payday.left} />
            <Safety safe={safe} t={t} />
            <p>{verdict}</p>
          </div>
          {plan.id !== "now" && buyer?.held && laterOn && (
            <p className="error plan-need">
              <Icon name="unsafe" size={18} />
              <span>
                {t("planNeeds", { d: dayName(laterOn), n: buyer.name })}{" "}
                {missing.map((paper) => t("orderMissing", { p: t(paperNames[paper.kind]), n: paper.owner })).join(" ")}
              </span>
            </p>
          )}
          <Button look="main" onClick={openDispatch}>
            {t("bizSeeOrder")}
          </Button>
          {plan.id !== "now" && <p className="note">{t("planAskSupplier")}</p>}
          {later && laterOn && buyer && (
            <PlanFacts
              items={[
                { name: t("planIfPaid", { d: dayName(laterOn), n: buyer.name }), value: formatMoney(later.paid) },
                { name: t("planIfUnpaid", { d: dayName(laterOn), n: buyer.name }), value: formatMoney(later.unpaid) },
              ]}
            />
          )}
        </>
      }
      board={<DispatchBoard view={view} rows={dispatchRows(plan.state, app.orders, last.date)} onOrder={openDispatch} />}
    />
  );
}
