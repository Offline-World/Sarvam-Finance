import { useRouter } from "next/navigation";
import { formatMoney } from "@/i18n";
import { addDays } from "@/lib/money/dates";
import { firstShortDay } from "@/lib/money/dispatch";
import { missingPapers } from "@/lib/money/orders";
import type { PaymentPlan, PaymentPlans } from "@/lib/money/week-plans";
import type { AppView } from "../app/use-app";
import { payLink } from "../dispatch/chosen-way";
import { paperNames } from "../dispatch/order";
import type { Stop } from "./date-line";
import { PlanLayout, usePick } from "./plan-layout";
import { say, wordsFor } from "./words";

/** Room at both ends of the line. More would push payments a day apart into each other. */
const DAYS_AROUND = 1;

/** Who gets paid on which day. Nothing is saved here: Pay everyone opens with the way picked here. */
export function PaymentChoice({ view, found }: { view: AppView; found: PaymentPlans }) {
  const { t, app, state } = view;
  const router = useRouter();
  const { plans, last, movable, buyer, laterOn } = found;
  const { short, the, start, weekday, day } = wordsFor(view);
  const [plan, pick] = usePick(found);
  const canChoose = plans.length > 1;
  const minimum = formatMoney(state.minimumBalance);
  const payday = weekday(last.date);

  const priya = () => {
    const enough = { l: short(last.name), w: payday };
    if (found.suggested === "parts") return t("planSayParts", { n: the(movable!.name), ...enough });
    if (buyer && plans.some((one) => one.id === "after" && one.safe))
      return t("planSayAfter", { n: the(movable!.name), b: buyer.name, ...enough });
    // There is always a short day here, because these plans are only made when there is.
    const tight = firstShortDay(state, last.date)!;
    return t("planSayShort", { a: formatMoney(tight.short), d: day(tight.date) });
  };
  const nameOf = ({ id }: PaymentPlan) => {
    if (id === "now") return t("planNow");
    return id === "parts" ? t("planTwoParts") : t("planAfterBuyer", { b: buyer!.name });
  };
  const leftAfter = ({ payday: { left } }: PaymentPlan) =>
    t(left < 0 ? "planBelowAfter" : "planLeftAfter", { a: formatMoney(Math.abs(left)), n: short(last.name) });

  const end = laterOn ?? last.date;
  const stops = (plan.state.dated ?? [])
    .filter((item) => item.date > state.today && item.date <= end && (item.direction === "out" || item.id === buyer?.id))
    .map((item): Stop => {
      const isMovable = movable !== null && item.id.startsWith(movable.id);
      const held = item.direction === "in" && item.held;
      return {
        id: item.id,
        name: item.direction === "in" ? `${item.name}, +${formatMoney(item.amount)}` : `${start(short(item.name))} ${formatMoney(item.amount)}`,
        when: held ? t("planStopHeld", { d: day(item.date) }) : item.id === last.id ? t("planDayDate", { w: payday, d: day(item.date) }) : day(item.date),
        date: item.date,
        trouble: held,
        chosen: isMovable && plan.id !== "now",
        // In two parts, the first stays where it was.
        was: item.id === movable?.id ? movable.date : undefined,
      };
    });
  const from = addDays(movable?.date ?? last.date, -DAYS_AROUND);

  const { safe, later, payday: check } = plan;
  const left = formatMoney(Math.abs(check.left));
  const missing = app.orders.filter((order) => order.paymentId === buyer?.id).flatMap(missingPapers);
  return (
    <PlanLayout
      view={view}
      title={t("planPayAsk", { w: payday, d: day(last.date) })}
      lead={say(
        t("planLeadHave", { a: formatMoney(state.balance) }),
        canChoose && movable && t("planPickPay", { n: the(movable.name) }),
      )}
      priya={priya()}
      ways={plans.map((one) => ({
        id: one.id,
        name: nameOf(one),
        change: one.pays.map((pay) => t("planPays", { a: formatMoney(pay.amount), d: day(pay.date) })).join(", "),
        safe: one.safe,
        status: leftAfter(one),
      }))}
      chosen={plan.id}
      suggested={found.suggested}
      onPick={pick}
      line={{ stops, scale: { from: from > state.today ? from : state.today, to: addDays(end, DAYS_AROUND) }, dateName: day }}
      safe={safe}
      big={t(check.left < 0 ? "planBelowOn" : "planLeftWeekday", { a: left, d: payday })}
      sub={safe
        ? say(t("dayClear", { m: minimum }), plan.id !== "now" && buyer && laterOn && t("planNeeds", { d: day(laterOn), n: buyer.name }))
        // The last day can be fine while an earlier one is short.
        : check.short > 0 ? t("dayShort", { a: formatMoney(check.short), m: minimum }) : t("planFallsBelow")}
      need={missing.map((paper) => (
        <p key={paper.kind} className="error">
          {t("orderMissing", { p: t(paperNames[paper.kind]), n: paper.owner })}
        </p>
      ))}
      facts={later && laterOn && buyer
        ? [
            { name: t("planIfPaid", { n: buyer.name }), value: formatMoney(later.paid), note: t("leftOn", { d: day(laterOn) }) },
            { name: t("planIfUnpaid", { n: buyer.name }), value: formatMoney(later.unpaid), note: t("leftOn", { d: day(laterOn) }) },
          ]
        : [{ name: t("minShort"), value: minimum }]}
      next={{
        label: t("bizSeeOrder"),
        note: plan.id === "now" ? t("planIsToday") : say(t("planAskSupplier"), t("payCarried")),
        onPress: () => router.push(payLink(plan.id)),
      }}
    />
  );
}
