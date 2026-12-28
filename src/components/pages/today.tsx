"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { ISODate } from "@/lib/money/dates";
import { forecast } from "@/lib/money/forecast";
import { forecastSaving } from "@/lib/money/goals";
import { sampleCategories } from "@/lib/money/sample";
import type { MoneyState } from "@/lib/money/types";
import { DayDetail, MonthDays, MonthPicker, MonthSpending, MonthTotals } from "../app/calendar";
import { calendarMonth } from "../app/calendar-month";
import { GoalList } from "../app/goal-list";
import { firstUnsafeDay, spendingRoom } from "../app/plan";
import { sampleName } from "../app/sample-names";
import type { AppState } from "../app/store";
import { Icon, Section } from "../app/ui";
import { useApp, type AppView } from "../app/use-app";
import { Answer, Warning, warningFor } from "../today/answer";
import { BankSplit } from "../today/bank-split";
import { NextUp } from "../today/next-up";
import { YearBars } from "../today/year-bars";
import "../today/today.css";

/** Closed until one is pressed. Goals are the only one that no month applies to. */
const topics = ["calendar", "spending", "goalsTitle"] as const;
type Topic = (typeof topics)[number];

/** This month, unless nothing happens in it. A shop's payments can all be next month, and a page of zeros says nothing. */
function firstMonth({ entries }: AppState, { today, recurring, habits, dated = [] }: MoneyState): ISODate {
  const next = dated.map((item) => item.date).filter((date) => date > today).sort()[0];
  const empty = !entries.length && !recurring.length && !habits.length;
  return `${(empty && next ? next : today).slice(0, 7)}-01`;
}

export function TodayPage() {
  const view = useApp();
  const { role, mode } = view.app;
  // Another person or a new starting day also starts the calendar again.
  return <Today key={`${role}-${mode}-${view.state.today}`} view={view} />;
}

function Today({ view }: { view: AppView }) {
  const { app, state, t, language } = view;
  const days = useMemo(() => forecast(state), [state]);
  const room = useMemo(() => spendingRoom(state), [state]);
  const unsafe = firstUnsafeDay(state, days);
  const warning = useMemo(() => warningFor(view, unsafe), [view, unsafe]);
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
  const [topic, setTopic] = useState<Topic | null>(null);
  const monthPart = useRef<HTMLElement>(null);

  const openCalendar = (day: ISODate = state.today) => {
    flushSync(() => {
      setMonth(`${day.slice(0, 7)}-01`);
      setPicked(day);
      setTopic("calendar");
    });
    monthPart.current?.focus({ preventScroll: true });
    monthPart.current?.scrollIntoView({ block: "start" });
  };

  return (
    <div className="page today">
      <div className="today-top" data-warning={warning ? true : undefined}>
        <Answer view={view} room={room} safe={!warning} />
        {warning && <Warning view={view} warning={warning} />}
        <BankSplit view={view} room={room} />
        <NextUp view={view} onOpen={openCalendar} />
      </div>
      <div className="today-year">
        <YearBars view={view} days={days} unsafe={unsafe} />
        <section className="today-priya" aria-labelledby="today-priya">
          <h2 id="today-priya">{t("askBefore")}</h2>
          <Image src="/priya/hello.webp" width={311} height={720} alt="" loading="lazy" unoptimized />
          <Link className="button button-main" href="/ask">
            <Icon name="ask" size={22} />
            {t("todayAskPriya")}
          </Link>
        </section>
      </div>
      <section className="month-room" ref={monthPart} tabIndex={-1} aria-labelledby="month">
        <h2 id="month" className="visually-hidden">{t("month")}</h2>
        <div className="month-sum">
          <MonthPicker view={view} month={month} onMonth={setMonth} />
          <MonthTotals view={view} days={calendar} />
        </div>
        <div className="topics">
          {topics.map((name) => (
            <button key={name} type="button" aria-expanded={name === topic} onClick={() => setTopic(name === topic ? null : name)}>
              {t(name)}
              <Icon name="next" size={22} />
            </button>
          ))}
        </div>
        {topic === "calendar" && (
          <div className="calendar-day">
            <MonthDays {...shared} selected={selected} onPick={setPicked} />
            <DayDetail view={view} day={selected} />
          </div>
        )}
        {topic === "spending" && <MonthSpending {...shared} />}
        {topic === "goalsTitle" && <Goals view={view} />}
      </section>
    </div>
  );
}

function Goals({ view }: { view: AppView }) {
  const { state, t } = view;
  const saving = useMemo(() => forecastSaving(state), [state]);
  return (
    <Section className="goals-large">
      <h3>{t("goals")}</h3>
      <GoalList view={view} state={state} saving={saving} wide />
    </Section>
  );
}
