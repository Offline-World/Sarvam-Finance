"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { formatMoney } from "@/i18n";
import { forecast } from "@/lib/money/forecast";
import { forecastSaving } from "@/lib/money/goals";
import { sampleCategories } from "@/lib/money/sample";
import type { ISODate } from "@/lib/money/dates";
import type { MoneyState } from "@/lib/money/types";
import { BalanceChart } from "../app/balance-chart";
import { DayDetail, MonthDays, MonthPicker, MonthSpending, MonthTotals } from "../app/calendar";
import { calendarMonth } from "../app/calendar-month";
import { GoalList } from "../app/goal-list";
import { firstUnsafeDay, monthlyLows, spendingRoom } from "../app/plan";
import { sampleName } from "../app/sample-names";
import type { AppState } from "../app/store";
import { BigAmount, Section } from "../app/ui";
import { useApp, type AppView } from "../app/use-app";
import ContextMeter from "../reactbits/ContextMeter";

/** The text sits over the graph only while the first months leave room for it. */
const TUCK_MONTHS = 5;
const TUCK_BELOW = 0.62;

/** Shown one at a time under the graph. Goals are the only one that no month applies to. */
const topics = ["calendar", "goalsTitle", "spending"] as const;
type Topic = (typeof topics)[number];

/** This month, unless nothing happens in it. A shop's payments can all be next month, and a page of zeros says nothing. */
function firstMonth({ entries }: AppState, { today, recurring, habits, dated = [] }: MoneyState): ISODate {
  const next = dated.map((item) => item.date).filter((date) => date > today).sort()[0];
  const empty = !entries.length && !recurring.length && !habits.length;
  return `${(empty && next ? next : today).slice(0, 7)}-01`;
}

export function TodayPage() {
  const view = useApp();
  // A new starting day also starts the calendar again.
  return <Today key={view.state.today} view={view} />;
}

function Today({ view }: { view: AppView }) {
  const { app, state, t, date, language } = view;
  const days = useMemo(() => forecast(state), [state]);
  const saving = useMemo(() => forecastSaving(state), [state]);
  const [month, setMonth] = useState(() => firstMonth(app, state));
  const [picked, setPicked] = useState(state.today);
  const calendar = useMemo(
    () =>
      calendarMonth(month, app, state, {
        category: (id) => sampleName(sampleCategories.find((category) => category.id === id)?.name ?? t("other"), language),
        unplanned: t("unplanned"),
        saved: t("toGoals"),
      }),
    [month, app, state, t, language],
  );
  const selected = calendar.find((day) => day.date === picked) ?? calendar[0];
  const shared = { view, month, days: calendar };
  const [topic, setTopic] = useState<Topic>("calendar");

  return (
    <div className="page">
      {app.mode === "sample" && (
        <p className="muted small">
          {t("sampleAsOf", { d: date(state.today, { day: "numeric", month: "long", year: "numeric" }) })}
        </p>
      )}
      <Overview view={view} days={days} />
      <div className="month-room">
        <MonthPicker view={view} month={month} onMonth={setMonth} />
        <MonthTotals view={view} days={calendar} />
        <div className="topics panel is-padded">
          <div className="tabs" role="group" aria-label={t("today")}>
            {topics.map((name) => (
              <button key={name} type="button" aria-pressed={name === topic} onClick={() => setTopic(name)}>
                {t(name)}
              </button>
            ))}
          </div>
          {topic === "calendar" && (
            <div className="calendar-day">
              <MonthDays {...shared} selected={selected} onPick={setPicked} />
              <DayDetail view={view} day={selected} />
            </div>
          )}
          {topic === "goalsTitle" && (
            <Section className="goals-large">
              <h2>{t("goals")}</h2>
              <GoalList view={view} state={state} saving={saving} wide />
            </Section>
          )}
          {topic === "spending" && <MonthSpending {...shared} />}
        </div>
      </div>
    </div>
  );
}

const phone = () => matchMedia("(max-width: 699px)");
const watchPhone = (changed: () => void) => {
  const media = phone();
  media.addEventListener("change", changed);
  return () => media.removeEventListener("change", changed);
};

/** What's free today, in front of the year ahead. */
function Overview({ view, days }: { view: AppView; days: ReturnType<typeof forecast> }) {
  const { state, t, date, longDate } = view;
  const room = useMemo(() => spendingRoom(state), [state]);
  const lows = useMemo(() => monthlyLows(state, days), [state, days]);
  const tightest = lows.reduce((low, day) => (day.low < low.low ? day : low));
  const unsafe = firstUnsafeDay(state, days);
  const peak = Math.max(...lows.map((day) => day.low));
  const tucked = lows.slice(0, TUCK_MONTHS).every((day) => day.low < peak * TUCK_BELOW);
  const minimum = formatMoney(state.minimumBalance);
  const height = useSyncExternalStore(watchPhone, () => (phone().matches ? 200 : 330), () => 200);

  return (
    <div className={`overview ${tucked ? "is-tucked" : ""}`}>
      <div className="overview-text">
        <h1>
          <span>{t("free")}</span>
          <BigAmount amount={room.free} />
        </h1>
        {unsafe ? (
          <div className="lead">
            <p className="error">{t("tightestUnsafe", { m: minimum, d: date(unsafe.date) })}</p>
            <p>
              {t("planUnsafeHelp")} <Link href="/plan">{t("openPlan")}</Link>{" "}
              {view.app.role === "business" ? (
                <Link href="/dispatch">{t("bizSeeOrder")}</Link>
              ) : (
                <Link href="/savings">{t("openSavings")}</Link>
              )}
            </p>
          </div>
        ) : (
          <div className="lead">
            <p>{t("tightest", { m: minimum, d: date(tightest.date, { month: "long" }) })}</p>
            {room.free > 0 && room.laterWarning && (
              <p>
                {t("spendWarning", {
                  l: formatMoney(room.laterWarning.amount),
                  d: longDate(room.laterWarning.date),
                })}
              </p>
            )}
          </div>
        )}
      </div>
      <div className="overview-meter">
        {room.needed + room.minimum > room.balance ? (
          <p className="note">
            {t("meterShort", { a: formatMoney(room.needed + room.minimum), b: formatMoney(room.balance) })}
          </p>
        ) : (
          <ContextMeter
            title={t("spokenFor")}
            limit={room.balance}
            defaultOpen={false}
            width={340}
            radius={3}
            segments={48}
            color="var(--ink)"
            surfaceColor="var(--page)"
            formatAmount={formatMoney}
            words={{ used: t("used"), of: t("outOf"), available: t("free"), over: t("shortBy") }}
            items={[
              {
                label: t("neededUntil", { d: date(room.neededUntil, { day: "numeric", month: "short" }) }),
                tokens: room.needed,
                color: "var(--ink)",
              },
              { label: t("minShort"), tokens: room.minimum, color: "var(--accent)" },
            ]}
          />
        )}
      </div>
      <p className="overview-graph">
        {t("todayGraph")} <span className="overview-tap">{t("todayTap")}</span>
      </p>
      <BalanceChart view={view} state={state} days={days} height={height} namePayment />
    </div>
  );
}
