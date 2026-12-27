import Link from "next/link";
import { formatMoney } from "@/i18n";
import type { ISODate } from "@/lib/money/dates";
import type { GoalPlan, GoalPlans } from "@/lib/money/plans";
import { Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import { lettersFor } from "./plan-line";
import { PlanBoard, PlanFacts, PlanLayout, usePick, type BoardTone } from "./plan-layout";

/** More year names than this would run into each other on a phone. */
const MOST_YEARS = 6;

/** The first day of each new year on the line, or of every few when there are many. */
function newYears(from: ISODate, to: ISODate) {
  const [first, last] = [from, to].map((date) => Number(date.slice(0, 4)));
  const step = Math.ceil((last - first) / MOST_YEARS);
  return Array.from({ length: last - first }, (_, i) => first + 1 + i)
    .filter((_, i) => i % step === 0)
    .map((year) => ({ date: `${year}-01-01`, label: String(year) }));
}

/** How much to save in the year, and which goal gets the money first. */
export function GoalChoice({ view, found }: { view: AppView; found: GoalPlans }) {
  const { t, date, state } = view;
  const { plans, focus, year } = found;
  const [plan, pick] = usePick(found);
  const now = plans[0];
  const hasReserve = state.reserve.target > 0;

  const nameOf = ({ id, firstGoal }: GoalPlan) => {
    if (id === "now") return t("planNow");
    if (!firstGoal) return t("planSaveMore");
    return t(id === "more" ? "planFirstMore" : "planFirst", { n: firstGoal });
  };
  const stops = [...(hasReserve ? [{ id: "reserve", name: t("reserve") }] : []), ...state.goals];
  const letters = lettersFor(stops.map(({ name }) => name));
  const datesIn = (one: GoalPlan): [string, ISODate | null, boolean][] => [
    ...(hasReserve ? [["reserve", one.reserveFullOn, false] as [string, ISODate | null, boolean]] : []),
    ...one.goals.map((goal): [string, ISODate | null, boolean] => [goal.id, goal.reachedOn, !goal.inTime]),
  ];
  const to = plans
    .flatMap((one) => datesIn(one).map(([, day]) => day))
    .reduce<ISODate>((latest, day) => (day !== null && day > latest ? day : latest), `${year}-12-31`);

  const rows = plans.map((one) => {
    const late = one.goals.filter((goal) => !goal.inTime);
    return {
      id: one.id,
      name: nameOf(one),
      details: [
        t("planMonthly", { a: formatMoney(one.state.monthlySaving) }),
        ...(late.length === 0 && one.goals.length > 0 ? [t("planAllInTime")] : []),
        t("planBankLeft", { a: formatMoney(one.bankAtYearEnd), y: year }),
      ],
      trouble: [...late.map((goal) => t("planLate", { n: goal.name })), ...(one.safe ? [] : [t("falls")])],
      marks: datesIn(one).flatMap(([id, day, trouble]) =>
        day === null ? [] : [{ id, date: day, letter: letters[stops.findIndex((stop) => stop.id === id)], trouble }]),
    };
  });

  const goal = plan.goals.find(({ id }) => id === focus);
  const main = goal ?? { name: t("reserve"), reachedOn: plan.reserveFullOn };
  const status = goal && t(goal.inTime ? "inTime" : "lateFor", { d: date(goal.wantedBy) });
  const moved = (months: number | null) =>
    months === null ? false : months > 0 ? t("planSooner", { n: months }) : months < 0 ? t("planLater", { n: -months }) : t("noChange");
  const asNow = (value: number, before: number) =>
    formatMoney(value) !== formatMoney(before) && t("planAsNow", { a: formatMoney(before) });
  const shortDate = (day: ISODate | null) => (day ? date(day, { month: "short", year: "numeric" }) : t("never"));

  return (
    <PlanLayout
      view={view}
      title={t("planTitle", { y: year })}
      help={t("planPick")}
      rows={rows}
      chosen={plan.id}
      onPick={pick}
      scale={{ from: state.today, to, ticks: newYears(state.today, to) }}
      legend={stops.map(({ name }, i) => ({ letter: letters[i], name }))}
      say={[main.name, date(main.reachedOn), status].filter(Boolean).join(", ")}
      change={plan.change}
      result={
        <>
          <div>
            <p className="plan-about">{main.name}</p>
            <p className="plan-date">{date(main.reachedOn)}</p>
            {goal && (
              <p className={`plan-status ${goal.inTime ? "is-safe" : "is-unsafe"}`}>
                <Icon name={goal.inTime ? "safe" : "unsafe"} size={18} /> {status}
              </p>
            )}
            {goal && plan.id !== "now" && goal.sooner !== null && <p className="plan-gain">{moved(goal.sooner)}</p>}
          </div>
          <PlanFacts
            items={[
              ...plan.goals
                .filter(({ id }) => id !== focus)
                .map((other) => ({ name: other.name, value: date(other.reachedOn), note: plan.id !== "now" && moved(other.sooner) })),
              {
                name: t("planBank", { y: year }),
                value: formatMoney(plan.bankAtYearEnd),
                note: asNow(plan.bankAtYearEnd, now.bankAtYearEnd),
              },
              { name: t("free"), value: formatMoney(plan.freeToday), note: asNow(plan.freeToday, now.freeToday) },
            ]}
          />
        </>
      }
      after={
        <>
          {plans.length === 1 && <p>{now.safe ? t("planBest") : t("planUnsafeHelp")}</p>}
          <p>
            <Link href="/savings">{t("planMore")}</Link>
          </p>
        </>
      }
      board={
        <PlanBoard
          t={t}
          caption={t("goals")}
          about="goal"
          rows={[
            {
              id: "saved",
              when: date(state.today, { day: "numeric", month: "short" }),
              name: t("savedSoFar"),
              amount: formatMoney(found.savedSoFar),
              status: t("boardToday"),
              tone: "today",
            },
            ...(hasReserve
              ? [{
                  id: "reserve",
                  when: shortDate(plan.reserveFullOn),
                  name: t("reserve"),
                  amount: formatMoney(state.reserve.target),
                  status: plan.reserveFullOn ? t("boardFull") : "",
                  tone: "onTime" as BoardTone,
                }]
              : []),
            ...plan.goals
              .toSorted((a, b) => (a.reachedOn ?? "9").localeCompare(b.reachedOn ?? "9"))
              .map((one) => ({
                id: one.id,
                when: shortDate(one.reachedOn),
                name: one.name,
                amount: formatMoney(one.target),
                status: t(one.inTime ? "boardInTime" : "boardLate"),
                tone: (one.inTime ? "clears" : "tooLow") as BoardTone,
              })),
          ]}
        />
      }
    />
  );
}
