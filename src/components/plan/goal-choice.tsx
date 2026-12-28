import { formatMoney } from "@/i18n";
import type { ISODate } from "@/lib/money/dates";
import type { GoalPlan, GoalPlans, PlannedGoal } from "@/lib/money/plans";
import type { AppView } from "../app/use-app";
import type { Stop } from "./date-line";
import { PlanLayout, usePick, type Fact } from "./plan-layout";
import { monthsLate, say, wordsFor } from "./words";

/** More year names than this would run into each other. */
const MOST_YEARS = 6;

/** The first day of each new year on the line, or of every few when there are many. */
function newYears(from: ISODate, to: ISODate) {
  const [first, last] = [from, to].map((date) => Number(date.slice(0, 4)));
  const step = Math.ceil((last - first) / MOST_YEARS);
  return Array.from({ length: last - first }, (_, i) => first + 1 + i)
    .filter((_, i) => i % step === 0)
    .map((year) => ({ date: `${year}-01-01`, label: String(year) }));
}

/** How much to save each month, and which goal gets the money first. */
export function GoalChoice({ view, found }: { view: AppView; found: GoalPlans }) {
  const { t, date, state } = view;
  const { today } = state;
  const { plans, focus, year } = found;
  const { short, the, start, isShort } = wordsFor(view);
  const [plan, pick] = usePick(found);
  const now = plans[0];
  const first = plans.find(({ id }) => id === "first");
  const less = plans.find(({ id }) => id === "less");
  const more = plans.find(({ id }) => id === "more");

  const named = (name: string) => start(short(name));
  const goalIn = (one: GoalPlan, id: string | null) => one.goals.find((goal) => goal.id === id);
  const lateIn = (one: GoalPlan) => one.goals.filter((goal) => !goal.inTime);
  const hasReserve = state.reserve.target > 0;

  /** What the plans are about: one goal, or only a reserve to fill. */
  const goal = goalIn(plan, focus);
  const goalNow = goalIn(now, focus);
  const name = goal ? named(goal.name) : t("reserve");
  const reachedNow = goalNow ? goalNow.reachedOn : now.reserveFullOn;
  const reached = goal ? goal.reachedOn : plan.reserveFullOn;
  const allSaved = reachedNow === today;

  const canChoose = plans.length > 1;
  const title = () => {
    if (allSaved) return t("planSavedTitle", { n: name });
    if (!goalNow) return t("planReserveTitle");
    if (goalNow.inTime) return t(canChoose ? "planSoonerTitle" : "planOnTimeTitle", { n: name });
    if (!canChoose) return t("planLate", { n: name });
    return isShort(goalNow.name) ? t("planGetTitle", { n: short(goalNow.name) }) : t("planReachTitle", { n: name });
  };
  const lead = !now.safe && !allSaved ? say(t("goalsUnsafe"), canChoose && t("planPickWay")) : say(
    !allSaved && (reachedNow ? t(goalNow ? "planLeadDate" : "planLeadFull", { d: date(reachedNow) }) : t("planLeadNever")),
    !allSaved && !!goalNow && t("planLeadWant", { d: date(goalNow.wantedBy) }),
    canChoose && t("planPickWay"),
  );

  const priya = () => {
    const sooner = goalIn(first ?? now, focus)?.sooner;
    if (found.suggested === "first" && first?.firstGoal) {
      const values = { n: the(first.firstGoal), a: formatMoney(state.monthlySaving) };
      return sooner
        ? t("planSayFirst", { ...values, m: sooner })
        : t("planSayFirstDate", { ...values, d: date(goalIn(first, focus)!.reachedOn) });
    }
    if (less) return t("planSayLess", { a: formatMoney(less.state.monthlySaving), b: formatMoney(state.monthlySaving) });
    if (!now.safe) return t("planUnsafeHelp");
    if (more) {
      const gain = goalIn(more, focus)?.sooner;
      const a = formatMoney(more.state.monthlySaving);
      return gain && goalNow ? t("planSayMore", { a, n: the(goalNow.name), m: gain }) : t("planSaySafeMore", { a });
    }
    if (allSaved) return t("planSaySaved");
    return t(lateIn(now).length > 0 ? "planBest" : "planSayWorks");
  };

  const changeOf = (one: GoalPlan) => {
    const a = formatMoney(one.state.monthlySaving);
    // The goals fill together, so without the shares the dates look as if they were in the wrong order.
    const open = one.goals.filter(({ id }) => goalIn(now, id)?.reachedOn !== today);
    const all = state.goals.filter(({ id }) => open.some((goal) => goal.id === id));
    const shares = all.reduce((sum, { share }) => sum + share, 0);
    if (one.id === "now" && all.length === 2 && shares > 0) {
      const [x, y] = all;
      const n = Math.round((100 * x.share) / shares);
      return t("planShared", { a, x: short(x.name), n, y: short(y.name), m: 100 - n });
    }
    if (one.id !== "first" || !one.firstGoal) return t("planSave", { a });
    const others = one.goals.filter(({ id }) => id !== focus);
    return others.length === 1
      ? t("planSameBefore", { a, n: short(one.firstGoal), o: short(others[0].name) })
      : t("planSameFirst", { a, n: short(one.firstGoal) });
  };
  const nameOf = ({ id, firstGoal }: GoalPlan) => {
    if (id === "now") return t("planNow");
    if (id === "less") return t("planSaveLess");
    if (!firstGoal) return t("planSaveMore");
    return t(id === "more" ? "planFirstMore" : "planFirst", { n: named(firstGoal) });
  };
  const lateness = (one: PlannedGoal) => {
    const n = named(one.name);
    if (!one.reachedOn) return t("planNeverGoal", { n });
    const m = monthsLate(one.wantedBy, one.reachedOn);
    return m > 0 ? t("planMonthsLate", { n, m }) : t("planLate", { n });
  };
  const statusOf = (one: GoalPlan) => {
    const late = lateIn(one);
    if (!one.safe) return t("falls");
    if (late.length > 1) return t("planManyLate", { n: late.length });
    if (late.length === 1) return lateness(late[0]);
    if (one.goals.length > 0) return t("planAllInTime");
    return one.reserveFullOn ? t("planFullOn", { d: date(one.reserveFullOn) }) : t("never");
  };
  const isFine = (one: GoalPlan) =>
    one.safe && lateIn(one).length === 0 && (one.goals.length > 0 || one.reserveFullOn !== null);

  // What is already saved for has no date to wait for.
  const stops: Stop[] = [
    ...(hasReserve && now.reserveFullOn !== today
      ? [{
          id: "reserve",
          name: t("reserve"),
          when: date(plan.reserveFullOn),
          date: plan.reserveFullOn,
          was: now.reserveFullOn,
          trouble: plan.reserveFullOn === null || !plan.safe,
        }]
      : []),
    ...plan.goals
      .filter(({ id }) => goalIn(now, id)?.reachedOn !== today)
      .map((one) => ({
        id: one.id,
        name: one.name,
        when: one.inTime || !one.reachedOn ? date(one.reachedOn) : t("planStopLate", { d: date(one.reachedOn) }),
        date: one.reachedOn,
        was: goalIn(now, one.id)?.reachedOn,
        trouble: !one.inTime || !plan.safe,
        chosen: one.id === focus && plan.id !== "now",
      })),
  ];
  // The same length for every way, so the dots can be compared.
  const to = plans
    .flatMap((one) => [one.reserveFullOn, ...one.goals.map(({ reachedOn }) => reachedOn)])
    .reduce<ISODate>((latest, day) => (day !== null && day > latest ? day : latest), `${year}-12-31`);

  const others = plan.goals.filter(({ id }) => id !== focus);
  const isSame = (one: PlannedGoal) => one.reachedOn === goalIn(now, one.id)?.reachedOn;
  const moveOf = ({ sooner, name: other }: PlannedGoal) => {
    if (!sooner) return null;
    const values = { n: named(other), m: Math.abs(sooner) };
    return t(sooner > 0 ? "planOtherSooner" : "planOtherLater", values);
  };
  const extra = plan.state.monthlySaving - state.monthlySaving;
  const wanted = goal && date(goal.wantedBy);
  const sub = say(
    plan.id !== "now" && !!goal?.sooner && goal.sooner > 0 && t("planGain", { m: goal.sooner }),
    goal && wanted && !allSaved && (plan.id === "now" || !goal.inTime) &&
      t(goal.inTime ? "planWantInTime" : "planWantLate", { d: wanted }),
    plan.id !== "now" && (others.every(isSame) && plan.reserveFullOn === now.reserveFullOn
      ? t("planNothingMoves")
      : say(...others.slice(0, 2).map(moveOf))),
    plan.id !== "now" && (extra > 0 ? t("planMoreAmount", { a: formatMoney(extra) }) : extra === 0 && t("planSameAmount")),
    !plan.safe && t("goalsUnsafe"),
  );

  /** What changed against today's plan, for the small line under a fact. */
  const against = (value: string, before: string) =>
    plan.id === "now" ? undefined : value === before ? t("noChange") : t("planNowIs", { a: before });
  const factOf = (value: number, before: number): Omit<Fact, "name"> => ({
    value: formatMoney(value),
    note: against(formatMoney(value), formatMoney(before)),
  });
  const facts: Fact[] = [
    ...others.slice(0, 1).map((one) => ({
      name: one.name,
      value: date(one.reachedOn),
      note: against(date(one.reachedOn), date(goalIn(now, one.id)!.reachedOn)) ?? (one.inTime ? t("planInTime") : lateness(one)),
    })),
    { name: t("planBank", { y: year }), ...factOf(plan.bankAtYearEnd, now.bankAtYearEnd) },
    { name: t("free"), ...factOf(plan.freeToday, now.freeToday) },
  ];

  return (
    <PlanLayout
      view={view}
      title={title()}
      lead={lead}
      priya={priya()}
      ways={plans.map((one) => ({ id: one.id, name: nameOf(one), change: changeOf(one), safe: isFine(one), status: statusOf(one) }))}
      chosen={plan.id}
      suggested={found.suggested}
      onPick={pick}
      line={{ stops, scale: { from: today, to, ticks: newYears(today, to) }, dateName: date }}
      safe={isFine(plan)}
      big={!plan.safe && !allSaved ? t("planFallsBelow") : allSaved ? t("planSavedTitle", { n: name }) : reached ? t(goal ? "planOn" : "planReserveOn", { n: name, d: date(reached) }) : t("planNeverGoal", { n: name })}
      sub={sub}
      facts={facts}
      change={plan.change}
    />
  );
}
