"use client";

import type { KeyboardEvent } from "react";
import { formatMoney, formatShort, type TextKey } from "@/i18n";
import { addDays, addMonths, type ISODate } from "@/lib/money/dates";
import type { CalendarDay, CalendarItem } from "./calendar-month";
import { ItemIcon } from "./item-icon";
import "./month.css";
import { Button, Icon, Section, Select } from "./ui";
import type { AppView } from "./use-app";

const MONTHS_AHEAD = 12;
const A_SUNDAY = "2026-12-06";
const TOP_ITEMS = 6;

interface MonthProps {
  view: AppView;
  month: ISODate;
  days: CalendarDay[];
}

interface PickerProps {
  view: AppView;
  month: ISODate;
  onMonth: (month: ISODate) => void;
}

/** Which month the calendar and the spending show. */
export function MonthPicker({ view: { t, date, state }, month, onMonth }: PickerProps) {
  const thisMonth = `${state.today.slice(0, 7)}-01`;
  const months = Array.from({ length: MONTHS_AHEAD + 1 }, (_, i) => addMonths(thisMonth, i));
  const at = months.indexOf(month);
  return (
    <div className="month-picker row tight">
      <Select
        ariaLabel={t("month")}
        value={month}
        onChange={onMonth}
        menuWidth={210}
        options={months.map((value) => ({ value, label: date(value, { month: "long", year: "numeric" }) }))}
      />
      <Button look="icon" aria-label={t("previousMonth")} disabled={at <= 0} onClick={() => onMonth(months[at - 1])}>
        <Icon name="previous" size={22} />
      </Button>
      <Button
        look="icon"
        aria-label={t("nextMonth")}
        disabled={at >= MONTHS_AHEAD}
        onClick={() => onMonth(months[at + 1])}
      >
        <Icon name="next" size={22} />
      </Button>
    </div>
  );
}

/** The month as a sum: earnings, minus expenses, minus goals, equals what's left. */
export function MonthTotals({ view: { t }, days }: Pick<MonthProps, "view" | "days">) {
  const total = (kind: CalendarItem["kind"]) => Math.round(days.reduce((sum, day) => sum + day[kind], 0));
  const [earned, spent, saved] = [total("in"), total("out"), total("saved")];
  const figures: [CalendarItem["kind"] | "left", TextKey, number][] = [
    ["in", "earn", earned],
    ["out", "spend", spent],
    ["saved", "toGoals", saved],
    ["left", "left", earned - spent - saved],
  ];
  return (
    <dl className="month-totals" aria-live="polite">
      {figures.map(([kind, name, amount]) => (
        <div key={kind} className="total" data-kind={kind} data-short={amount < 0 || undefined}>
          <dt>{t(name)}</dt>
          <dd>
            {amount < 0 && <Icon name="unsafe" size={24} />}
            {formatMoney(amount)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function MonthDays({
  view: { t, date, state },
  month,
  days,
  selected,
  onPick,
}: MonthProps & { selected: CalendarDay; onPick: (date: ISODate) => void }) {
  const weekdays = Array.from({ length: 7 }, (_, i) => date(addDays(A_SUNDAY, i), { weekday: "short" }));
  const blanks = new Date(`${month}T00:00:00Z`).getUTCDay();
  return (
    <Section className="calendar">
      <h2 className="visually-hidden">{t("calendar")}</h2>
      <div className="weekdays" aria-hidden="true">
        {weekdays.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>
      <div className="days" role="group" aria-label={t("calendar")} onKeyDown={moveByArrow}>
        {Array.from({ length: blanks }, (_, i) => (
          <i key={i} />
        ))}
        {days.map((day) => (
          <DayButton
            key={day.date}
            day={day}
            today={state.today}
            selected={day === selected}
            label={[
              date(day.date, { day: "numeric", month: "long" }),
              day.in && t("inAmount", { a: formatMoney(day.in) }),
              day.out && t("outAmount", { a: formatMoney(day.out) }),
              day.saved && t("savedAmount", { a: formatMoney(day.saved) }),
            ]
              .filter(Boolean)
              .join(", ")}
            onPick={() => onPick(day.date)}
          />
        ))}
      </div>
    </Section>
  );
}

const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/** Arrow keys walk the days, a week at a time up and down. */
function moveByArrow(event: KeyboardEvent<HTMLElement>) {
  if (!(event.key in steps)) return;
  const days = [...event.currentTarget.querySelectorAll("button")];
  const next = days[days.indexOf(event.target as HTMLButtonElement) + steps[event.key]];
  event.preventDefault();
  next?.focus();
}

interface DayProps {
  day: CalendarDay;
  today: ISODate;
  selected: boolean;
  /** The day in full, for screen readers. It follows the text on the button, so both can be said to press it. */
  label: string;
  onPick: () => void;
}

/** Pay, bills and savings get a picture and an amount. Everyday spending shows only once it has happened. */
function DayButton({ day, today, selected, label, onPick }: DayProps) {
  const events = day.items.filter((item) => item.kind !== "out" || item.from === "bill" || item.from === "unplanned");
  const main = events.find((item) => item.kind === "in") ?? events[0];
  const kind = main?.kind ?? (day.date <= today && day.out > 0 ? "spent" : undefined);
  const amount = {
    in: `+${formatShort(day.in)}`,
    out: `-${formatShort(day.out)}`,
    saved: formatShort(day.saved),
    spent: `-${formatShort(day.out)}`,
  };
  return (
    <button
      type="button"
      className="day"
      data-kind={kind}
      aria-pressed={selected}
      aria-current={day.date === today ? "date" : undefined}
      onClick={onPick}
    >
      <span className="day-top">
        <span className="day-number">{Number(day.date.slice(8))}</span>
        {events.slice(0, 2).map((item, i) => (
          <ItemIcon key={`${item.name}-${i}`} item={item} />
        ))}
      </span>
      {kind && <span className="day-amount">{amount[kind]}</span>}
      <span className="visually-hidden">, {label}</span>
    </button>
  );
}

export function DayDetail({ view: { t, date, state }, day }: { view: AppView; day: CalendarDay }) {
  return (
    <Section className="day-detail" aria-live="polite">
      <h2>{date(day.date, { weekday: "long", day: "numeric", month: "long" })}</h2>
      <ul className="lines">
        {day.items.map((item, i) => (
          <li key={`${item.name}-${i}`}>
            <span className="day-item">
              <span className="money-chip" data-kind={item.kind}>
                <ItemIcon item={item} size={20} />
              </span>
              {item.name}
            </span>
            <b className={item.kind === "in" ? "earned" : ""}>
              {item.kind === "in" ? "+" : "-"}
              {formatMoney(item.amount)}
            </b>
          </li>
        ))}
      </ul>
      {day.items.length === 0 && <p className="muted">{t("nothingThatDay")}</p>}
      {day.date > state.today && <p className="muted small">{t("calendarNote")}</p>}
    </Section>
  );
}

/** What the month's money went on, largest first. */
export function MonthSpending({ view: { t, date }, month, days }: MonthProps) {
  const totals = new Map<string, number>();
  for (const item of days.flatMap((day) => day.items))
    if (item.kind === "out") totals.set(item.name, (totals.get(item.name) ?? 0) + item.amount);
  const sorted = [...totals].sort((a, b) => b[1] - a[1]);
  const small = sorted.length > TOP_ITEMS + 1 ? sorted.splice(TOP_ITEMS) : [];
  if (small.length > 0)
    sorted.push([t("smallerOnes", { n: small.length }), small.reduce((sum, [, amount]) => sum + amount, 0)]);
  const most = Math.max(...sorted.map(([, amount]) => amount));
  return (
    <Section>
      <h2 className="visually-hidden">{t("whereGoes", { m: date(month, { month: "long" }) })}</h2>
      <ul className="spending">
        {sorted.map(([name, amount]) => (
          <li key={name}>
            <span>{name}</span>
            <i style={{ width: `${(100 * amount) / most}%` }} />
            <b>{formatMoney(amount)}</b>
          </li>
        ))}
      </ul>
    </Section>
  );
}
