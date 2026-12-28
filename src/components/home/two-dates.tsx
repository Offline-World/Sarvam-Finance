"use client";

import { ShoppingBag01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState } from "react";
import { formatDate, formatMoney, type Language } from "@/i18n";
import { monthName } from "@/i18n/format";
import { CoinFlag } from "../app/coin-flag";
import { Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import { PHONE_PRICE } from "./board-rows";
import { HIM, monthsOf, YEARS, type Month } from "./his-year";
import "./two-dates.css";

const MONTHS = { buys: monthsOf(YEARS.buys.lows), waits: monthsOf(YEARS.waits.lows) };
/** Both graphs have the same height for the same amount, with room at each end for the figures. */
const every = [...MONTHS.buys, ...MONTHS.waits].map(({ low }) => low);
const TOP = Math.max(...every) * 1.2;
const BOTTOM = Math.min(...every) * 1.3;
/** How far down the graph an amount is, in hundredths. */
const down = (amount: number) => ((TOP - amount) / (TOP - BOTTOM)) * 100;
const isLow = ({ low }: Month) => low < HIM.minimumBalance;
const WORST = MONTHS.buys.findIndex(({ low }) => low === Math.min(...MONTHS.buys.map((month) => month.low)));

/** With a real minus sign, which a hyphen in front of large figures doesn't look like. */
const signed = (amount: number) => formatMoney(amount).replace("-", "−");

interface Props {
  t: AppView["t"];
  language: Language;
}

/** The same phone bought on two dates: for each, the least money he has in every month of the year. */
export function TwoDates({ t, language }: Props) {
  /** The month whose figures are shown, the same one in both graphs. */
  const [at, setAt] = useState(WORST);
  const on = (date: string) => formatDate(date, language, { day: "numeric", month: "long" });
  const ways = [
    { name: t("homeBuys", { d: on(YEARS.buys.phoneOn) }), phoneOn: YEARS.buys.phoneOn, months: MONTHS.buys },
    { name: t("trainWaits", { date: on(YEARS.waits.phoneOn) }), phoneOn: YEARS.waits.phoneOn, months: MONTHS.waits },
  ];

  return (
    <section id="how" className="dates" aria-labelledby="dates-title">
      <h2 id="dates-title" className="home-title">{t("homeTwoTitle")}</h2>
      <p className="home-lead">{t("homeTwoLine", { n: t("homeMe"), p: formatMoney(PHONE_PRICE) })}</p>

      <div className="dates-ways">
        {ways.map(({ name, phoneOn, months }) => {
          const low = months.filter(isLow).length;
          return (
            <article key={phoneOn} className="dates-way" data-safe={low === 0 || undefined}>
              <header>
                <CoinFlag safe={low === 0} size={120} />
                <div>
                  <h3>{name}</h3>
                  <p>{t(low > 0 ? "datesShort" : "datesFine", { n: low, m: months.length })}</p>
                </div>
              </header>
              <h4>{t("datesLeast")}</h4>
              <Year t={t} language={language} label={name} months={months} phoneOn={phoneOn} at={at} onMonth={setAt} />
              <Picked t={t} language={language} month={months[at]} />
            </article>
          );
        })}
      </div>
      <ul className="dates-key">
        <li data-low>{t("datesLow", { m: formatMoney(HIM.minimumBalance) })}</li>
        <li data-fine>{t("datesOk")}</li>
        <li><Bag /> {t("datesPhone")}</li>
        <li>{t("datesPress")}</li>
      </ul>

      <Why t={t} />
    </section>
  );
}

const Bag = () => <i className="dates-bag" aria-hidden="true"><HugeiconsIcon icon={ShoppingBag01Icon} size={18} strokeWidth={2.2} /></i>;

/** One bar for each month, up from nothing, or down when he owes. Red is under his minimum. */
function Year({ t, language, label, months, phoneOn, at, onMonth }: Props & {
  label: string;
  months: Month[];
  phoneOn: string;
  at: number;
  onMonth: (at: number) => void;
}) {
  const zero = down(0);
  return (
    <div className="dates-plot" role="group" aria-label={`${label}. ${t("datesLeast")}`}>
      <span className="dates-floor" style={{ top: `${down(HIM.minimumBalance)}%` }}><span>{formatMoney(HIM.minimumBalance)}</span></span>
      <span className="dates-zero" style={{ top: `${zero}%` }}><span>₹0</span></span>
      {months.map((month, i) => {
        const name = monthName(Number(month.date.slice(5, 7)), language);
        const end = down(month.low);
        return (
          <button
            key={month.date} type="button" aria-pressed={i === at} data-low={isLow(month) || undefined}
            aria-label={`${name}: ${signed(month.low)}`}
            onClick={() => onMonth(i)} onPointerEnter={(event) => event.pointerType === "mouse" && onMonth(i)}
          >
            <span className="dates-bar" data-under={month.low < 0 || undefined} style={{ top: `${Math.min(zero, end)}%`, height: `${Math.abs(end - zero)}%` }} />
            {month.date.slice(0, 7) === phoneOn.slice(0, 7) && <Bag />}
            <span className="dates-month">{language === "en" ? name.slice(0, 3) : name}</span>
          </button>
        );
      })}
    </div>
  );
}

/** The figures of the month that is pressed. */
function Picked({ t, language, month }: Props & { month: Month }) {
  const gap = formatMoney(Math.abs(month.low - HIM.minimumBalance));
  return (
    <p className="dates-picked">
      <span>{monthName(Number(month.date.slice(5, 7)), language)}</span>
      <b>{signed(month.low)}</b>
      <span>{t(isLow(month) ? "trainBelow" : "trainAbove", { a: gap })}</span>
    </p>
  );
}

const REASONS = [
  ["trustOneTitle", "trustOneText"],
  ["trustTwoTitle", "trustTwoText"],
  ["trustThreeTitle", "trustThreeText"],
  ["trustFourTitle", "trustFourText"],
] as const;

/** Why the figures can be trusted, for whoever asks. */
function Why({ t }: { t: AppView["t"] }) {
  return (
    <details className="dates-why">
      <summary>{t("trustTitle")} <Icon name="next" size={20} /></summary>
      <ul>
        {REASONS.map(([title, text]) => (
          <li key={title}>
            <h3>{t(title)}</h3>
            <p>{t(text)}</p>
          </li>
        ))}
      </ul>
      <p>{t("trustLimit")}</p>
    </details>
  );
}
