"use client";

import { formatMoney, formatShort } from "@/i18n";
import { addDays, addMonths, type ISODate } from "@/lib/money/dates";
import type { CalendarDay } from "./calendar-month";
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

/** What came in, went out and is left in the month. */
export function MonthTotals({ view: { t }, days }: Pick<MonthProps, "view" | "days">) {
  const total = (kind: "in" | "out" | "saved") => Math.round(days.reduce((sum, day) => sum + day[kind], 0));
  const [earned, spent, saved] = [total("in"), total("out"), total("saved")];
  const left = earned - spent - saved;
  const figures = [
    ["earn", earned],
    ["spend", spent],
    ["toGoals", saved],
    ["left", left],
  ] as const;
  return (
    <dl className="month-bar" aria-live="polite">
      {figures.map(([name, amount]) => (
        <div key={name}>
          <dt>{t(name)}</dt>
          <dd className={amount < 0 ? "short" : ""}>{formatMoney(amount)}</dd>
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
      <div className="days" role="group" aria-label={t("calendar")}>
        {Array.from({ length: blanks }, (_, i) => (
          <i key={i} />
        ))}
        {days.map((day) => (
          <DayButton
            key={day.date}
            day={day}
            today={day.date === state.today}
            selected={day === selected}
            label={[
              date(day.date, { day: "numeric", month: "long" }),
              day.in && t("inAmount", { a: formatMoney(day.in) }),
              day.out && t("outAmount", { a: formatMoney(day.out) }),
              day.saved && t("savedAmount", { a: formatMoney(day.saved) }),
            ]
              .filter(Boolean)
              .join(", ")}
            savedWord={t("savedWord")}
            onPick={() => onPick(day.date)}
          />
        ))}
      </div>
    </Section>
  );
}

function DayButton({
  day,
  today,
  selected,
  label,
  savedWord,
  onPick,
}: {
  day: CalendarDay;
  today: boolean;
  selected: boolean;
  label: string;
  savedWord: string;
  onPick: () => void;
}) {
  const hasBill = day.items.some((item) => item.kind === "out" && (item.from === "bill" || item.from === "unplanned"));
  return (
    <button
      type="button"
      className="day"
      aria-pressed={selected}
      aria-current={today ? "date" : undefined}
      aria-label={label}
      onClick={onPick}
    >
      <span className="day-number">{Number(day.date.slice(8))}</span>
      {day.in > 0 ? (
        <span className="earned">+{formatShort(day.in)}</span>
      ) : hasBill ? (
        <span>-{formatShort(day.out)}</span>
      ) : day.saved > 0 ? (
        <span>{savedWord}</span>
      ) : null}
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
            <span>{item.name}</span>
            <b className={item.kind === "in" ? "earned" : ""}>
              {item.kind === "in" ? "+" : "-"}
              {formatMoney(item.amount)}
            </b>
          </li>
        ))}
      </ul>
      {day.items.length === 0 && <p className="muted">{t("nothingThatDay")}</p>}
      {day.date > state.today && <p className="muted">{t("calendarNote")}</p>}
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
