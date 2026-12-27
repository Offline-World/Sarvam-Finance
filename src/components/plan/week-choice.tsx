import { formatMoney, type TextKey } from "@/i18n";
import { monthlyDates } from "@/lib/money/dates";
import type { SlowWeekPlan, SlowWeekPlans } from "@/lib/money/week-plans";
import { BigAmount, Safety } from "../app/ui";
import type { AppView } from "../app/use-app";
import { boardMoves, type MoveStatus } from "../home/board-rows";
import { lettersFor } from "./plan-line";
import { PlanBoard, PlanFacts, PlanLayout, usePick, type BoardTone } from "./plan-layout";

const BOARD_ROWS = 6;

/** The words and colour for each row. A payment asked about never appears here, so "best" is only another safe one. */
const statuses: Record<MoveStatus, [TextKey, BoardTone]> = {
  today: ["boardToday", "today"],
  onTime: ["boardOnTime", "onTime"],
  tight: ["boardTight", "onTime"],
  tooLow: ["boardTooLow", "tooLow"],
  held: ["boardHeld", "tooLow"],
  best: ["boardOnTime", "onTime"],
};

/** How the bills still get paid if this week brings in less. */
export function WeekChoice({ view, found }: { view: AppView; found: SlowWeekPlans }) {
  const { t, date, state } = view;
  const { plans, through } = found;
  const [plan, pick] = usePick(found);
  const now = plans[0];
  const bills = state.recurring.filter((bill) => bill.direction === "out");
  const letters = lettersFor(bills.map(({ name }) => name));
  const shortDate = (day: string) => date(day, { day: "numeric", month: "short" });
  // All of it is a few weeks away, so the year would only add length.
  const dayName = (day: string) => date(day, { day: "numeric", month: "long" });

  const nameOf = ({ id, moved }: SlowWeekPlan) => {
    if (id === "now") return t("planNow");
    if (!moved) return t("planCushion");
    return t(id === "cushion" ? "planAfterPaydayCushion" : "planAfterPayday", { n: moved.name });
  };
  const rows = plans.map((one) => {
    const { moved, cushion, tightest } = one;
    const left = t(tightest.left < 0 ? "planBelowOn" : "planLeftOn", {
      a: formatMoney(Math.abs(tightest.left)),
      d: dayName(tightest.date),
    });
    return {
      id: one.id,
      name: nameOf(one),
      details: [
        ...(moved ? [t("planBillDay", { n: moved.to, b: moved.from })] : []),
        ...(cushion ? [t("planAside", { a: formatMoney(cushion.monthly), n: cushion.day })] : []),
        ...(one.safe ? [left] : []),
      ],
      trouble: one.safe ? [] : [left],
      marks: one.state.recurring.flatMap((bill) => {
        const at = bills.findIndex(({ id }) => id === bill.id);
        return at < 0
          ? []
          : monthlyDates(state.today, bill.endsOn && bill.endsOn < through ? bill.endsOn : through, bill.day)
              .map((day) => ({ id: `${bill.id}-${day}`, date: day, letter: letters[at] }));
      }),
    };
  });

  const { tightest, safe, moved, cushion } = plan;
  const minimum = formatMoney(state.minimumBalance);
  const verdict = safe ? t("safe") : t("dayShort", { a: formatMoney(tightest.short), m: minimum });
  return (
    <PlanLayout
      view={view}
      title={t("planSlowTitle")}
      help={t("planSlowHelp", { a: formatMoney(found.slowPay), b: formatMoney(found.usualPay) })}
      rows={rows}
      chosen={plan.id}
      onPick={pick}
      scale={{
        from: state.today,
        to: through,
        ticks: (state.dated ?? [])
          .filter((item) => item.direction === "in" && !item.held && item.date > state.today && item.date <= through)
          .map((item) => ({ date: item.date, label: shortDate(item.date) })),
      }}
      legend={bills.map(({ name }, i) => ({ letter: letters[i], name }))}
      tickName={t("planPayday")}
      say={[dayName(tightest.date), formatMoney(tightest.left), verdict].join(", ")}
      change={plan.change}
      result={
        <>
          <div>
            <p className="plan-about">{t("homeSlowLabel")}</p>
            <BigAmount amount={tightest.left} />
            <p>{dayName(tightest.date)}</p>
            {safe ? <Safety safe t={t} /> : <p className="error">{verdict}</p>}
          </div>
          <PlanFacts
            items={[
              {
                name: t("planFreeUsual"),
                value: formatMoney(plan.freeToday),
                note: plan.freeToday !== now.freeToday && t("planAsNow", { a: formatMoney(now.freeToday) }),
              },
              ...(cushion ? [{ name: t("planCushionFull", { a: formatMoney(cushion.target) }), value: date(cushion.fullOn) }] : []),
            ]}
          />
          {moved && <p className="note">{t("planAskLender")}</p>}
        </>
      }
      after={
        plan.id === "now" && (safe
          ? <p>{t("planSlowBest")}</p>
          : plans.length === 1 && <p>{t("picNeeds", { a: formatMoney(tightest.short) })}</p>)
      }
      board={
        <PlanBoard
          t={t}
          caption={t("planSlowBoard")}
          about="boardMoney"
          rows={boardMoves(plan.slowState, BOARD_ROWS).map((move) => {
            const [status, tone] = statuses[move.status];
            return {
              id: move.id,
              when: shortDate(move.date),
              name: move.name ?? t("boardInBank"),
              amount: formatMoney(move.amount),
              status: t(status),
              tone,
            };
          })}
        />
      }
    />
  );
}
