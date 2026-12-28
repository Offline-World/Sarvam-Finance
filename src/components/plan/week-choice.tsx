import { formatMoney } from "@/i18n";
import { monthlyDates } from "@/lib/money/dates";
import type { SlowWeekPlan, SlowWeekPlans } from "@/lib/money/week-plans";
import type { AppView } from "../app/use-app";
import type { Stop } from "./date-line";
import { PlanLayout, usePick } from "./plan-layout";
import { say, wordsFor } from "./words";

/** How the bills still get paid if this week brings in less. */
export function WeekChoice({ view, found }: { view: AppView; found: SlowWeekPlans }) {
  const { t, date, state } = view;
  const { today } = state;
  const { plans, through } = found;
  const { short, the, start, nth, day } = wordsFor(view);
  const [plan, pick] = usePick(found);
  const now = plans[0];
  const canChoose = plans.length > 1;
  const minimum = formatMoney(state.minimumBalance);

  const paysIn = (one: SlowWeekPlan) =>
    (one.slowState.dated ?? [])
      .filter((item) => item.direction === "in" && !item.held && item.date > today && item.date <= through)
      .toSorted((a, b) => a.date.localeCompare(b.date));

  /** The bill that has to move, with the pay it is waiting for when that comes in between. */
  const moving = plans.find(({ moved }) => moved);
  const move = moving?.moved;
  const movingId = moving?.change.billDay?.id;
  const oldDays = move ? monthlyDates(today, through, move.from) : [];
  const out = oldDays.findLast((one) => one <= now.tightest.date);
  const to = move && out && monthlyDates(today, through, move.to).find((one) => one > out);
  const pay = out && to && paysIn(now).find((one) => one.date >= out && one.date < to)?.date;

  const priya = () => {
    if (move && pay) return t("planSayMove", { n: start(the(move.name)), d: day(out), p: day(pay), e: day(to) });
    if (move) return t("planSayMoveDay", { n: the(move.name), a: nth(move.to), b: nth(move.from) });
    return now.safe ? t("planSlowBest") : t("planSayNeed", { a: formatMoney(now.tightest.short) });
  };

  const nameOf = ({ id, moved }: SlowWeekPlan) => {
    if (id === "now") return t("planNow");
    if (id === "cushion") return t(moved ? "planAndAside" : "planCushion");
    return t(pay ? "planPayAfter" : "planPayLater", { n: the(moved!.name) });
  };
  const changeOf = ({ id, moved, cushion }: SlowWeekPlan) => {
    if (cushion) return t("planAsideOn", { a: formatMoney(cushion.monthly), n: nth(cushion.day) });
    if (id === "now") return move ? t("planBillOn", { n: start(short(move.name)), d: nth(move.from) }) : t("planUsualDays");
    return t("planDayNot", { a: nth(moved!.to), b: nth(moved!.from) });
  };
  const leftOn = ({ tightest: { left, date: on } }: SlowWeekPlan) =>
    t(left < 0 ? "planBelowOn" : "planLeftOn", { a: formatMoney(Math.abs(left)), d: day(on) });

  const stopsIn = (one: SlowWeekPlan): Stop[] => [
    ...paysIn(one).map((item, i): Stop => ({
      id: item.id,
      name: `+${formatMoney(item.amount)}`,
      when: t(i === 0 ? "planPaySlow" : "planPayOn", { d: day(item.date) }),
      date: item.date,
      side: "above",
    })),
    ...one.state.recurring
      .filter((bill) => bill.direction === "out")
      .flatMap((bill) => {
        const isMoved = bill.id === one.change.billDay?.id;
        const early = one.id === "now" && bill.id === movingId;
        const until = bill.endsOn && bill.endsOn < through ? bill.endsOn : through;
        return monthlyDates(today, until, bill.day).map((on): Stop => ({
          id: `${bill.id}-${on}`,
          name: `${start(short(bill.name))} ${formatMoney(bill.amount)}`,
          when: early ? t("planStopEarly", { d: day(on) }) : day(on),
          date: on,
          side: "below",
          trouble: early,
          chosen: isMoved,
          was: isMoved ? oldDays.findLast((old) => old < on) : undefined,
        }));
      }),
    ...(one.cushion
      ? monthlyDates(today, through, one.cushion.day).map((on): Stop => ({
          id: `aside-${on}`,
          name: t("planAsideStop", { a: formatMoney(one.cushion!.monthly) }),
          when: day(on),
          date: on,
          side: "below",
          chosen: true,
        }))
      : []),
  ];

  const { tightest, safe, moved, cushion } = plan;
  const free = formatMoney(plan.freeToday);
  return (
    <PlanLayout
      view={view}
      title={t("planSlowAsk")}
      lead={say(
        t("planLeadSlow", { a: formatMoney(found.slowPay), b: formatMoney(found.usualPay) }),
        canChoose && t(now.safe ? "planPickWay" : "planPickSafe"),
      )}
      priya={priya()}
      ways={plans.map((one) => ({
        id: one.id,
        name: nameOf(one),
        change: changeOf(one),
        safe: one.safe,
        status: one.safe ? t("planLowestDay", { a: formatMoney(one.tightest.left) }) : leftOn(one),
      }))}
      chosen={plan.id}
      suggested={found.suggested}
      onPick={pick}
      line={{ stops: stopsIn(plan), scale: { from: today, to: through }, dateName: day }}
      safe={safe}
      big={safe ? t("planLowest", { a: formatMoney(tightest.left) }) : leftOn(plan)}
      sub={safe
        ? say(
            t("planThatIs", { d: day(tightest.date) }),
            t("planKeepsMin", { m: minimum }),
            cushion?.fullOn && t("planAsideBy", { a: formatMoney(cushion.target), d: date(cushion.fullOn) }),
          )
        : t("dayShort", { a: formatMoney(tightest.short), m: minimum })}
      facts={[
        {
          name: t("planFreeUsual"),
          value: free,
          note: plan.id === "now" ? undefined
            : plan.freeToday === now.freeToday ? t("noChange") : t("planNowIs", { a: formatMoney(now.freeToday) }),
        },
        moved
          ? { name: t("planLenderFirst"), value: t("planLenderFee") }
          : { name: t("minShort"), value: minimum },
      ]}
      change={plan.change}
    />
  );
}
