"use client";

import { useId, useMemo, useState } from "react";
import { formatDate, formatMoney, type Language } from "@/i18n";
import { monthName } from "@/i18n/format";
import { CoinFlag } from "../app/coin-flag";
import { Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import { PHONE_PRICE } from "./board-rows";
import { dailySpending, dateOf, HIM, LAST, lowestDay, movesOn, SAME_FROM, YEARS, type Move } from "./his-year";
import "./two-dates.css";

const every = [...YEARS.buys.lows, ...YEARS.waits.lows];
/** Room above the highest payday for the words about 2 October. */
const TOP = Math.max(...every) * 1.14;
const BOTTOM = Math.min(...every) * 1.12;
/** How far along and how far down the graph, in hundredths. */
const across = (day: number) => (day / LAST) * 100;
const down = (amount: number) => ((TOP - amount) / (TOP - BOTTOM)) * 100;
const spot = (day: number, amount: number) => ({ left: `${across(day)}%`, top: `${down(amount)}%` });

const line = (lows: number[], from: number, to: number) =>
  `M${lows.slice(from, to + 1).map((low, i) => `${from + i} ${Math.round(down(low) * 10)}`).join("L")}`;
const FLOOR = Math.round(down(HIM.minimumBalance) * 10);
const LINES = {
  buys: line(YEARS.buys.lows, 0, SAME_FROM),
  waits: line(YEARS.waits.lows, 0, SAME_FROM),
  after: line(YEARS.waits.lows, SAME_FROM, LAST),
};
const FIRSTS = Array.from({ length: LAST + 1 }, (_, day) => day).filter((day) => dateOf(day).endsWith("-01"));
const LOWEST = lowestDay(YEARS.buys.lows);
const TICKS = [0, 50_000];

/** With a real minus sign, which a hyphen in front of large figures doesn't look like. */
const signed = (amount: number) => formatMoney(amount).replace("-", "−");

interface Props {
  t: AppView["t"];
  language: Language;
}

/** The same phone bought on two dates: what each does to his money, on every day of a year. */
export function TwoDates({ t, language }: Props) {
  const clip = useId();
  /** Null until the reader opens the part that looks at one day. */
  const [day, setDay] = useState<number | null>(null);
  const { buys, waits } = YEARS;
  const on = (date: string) => formatDate(date, language, { day: "numeric", month: "long" });
  const lowest = t("amountOn", { a: signed(buys.lows[LOWEST]), d: on(dateOf(LOWEST)) });
  const minimum = formatMoney(HIM.minimumBalance);
  const buysOn = t("homeBuys", { d: on(buys.phoneOn) });
  const waitsUntil = t("trainWaits", { date: on(waits.phoneOn) });
  const never = t("homeNeverBelow", { m: minimum });

  return (
    <section id="how" className="dates" aria-labelledby="dates-title">
      <h2 id="dates-title" className="home-title">{t("homeTwoTitle")}</h2>
      <p className="home-lead">{t("homeTwoLine", { n: t("homeMe"), p: formatMoney(PHONE_PRICE) })}</p>

      <div className="dates-card">
        <div className="dates-ways">
          <div className="dates-way">
            <CoinFlag safe={false} size={148} />
            <div>
              <h3>{buysOn}</h3>
              <p><b>{lowest}</b> {t("homeDaysBelow", { n: buys.below })}</p>
            </div>
          </div>
          <div className="dates-way" data-safe>
            <CoinFlag safe size={148} />
            <div>
              <h3>{waitsUntil}</h3>
              <p><b>{never}</b> {t("homeNoGoal")}</p>
            </div>
          </div>
        </div>

        <figure className="dates-year">
          <figcaption>
            <b>{t("homeChart")}</b>
            <span>{t("homeMinimum", { m: minimum })}</span>
          </figcaption>
          <div className="dates-plot" role="img" aria-label={`${t("homeChart")}. ${buysOn}: ${lowest}. ${waitsUntil}: ${never}`}>
            {TICKS.map((amount) => (
              <span key={amount} className="dates-tick" data-zero={amount === 0 || undefined} style={{ top: `${down(amount)}%` }}>
                {formatMoney(amount)}
              </span>
            ))}
            <svg viewBox={`0 0 ${LAST} 1000`} preserveAspectRatio="none">
              <clipPath id={clip}><rect y={FLOOR} width={LAST} height={1000 - FLOOR} /></clipPath>
              <path className="dates-under" clipPath={`url(#${clip})`} d={`${LINES.buys}V${FLOOR}H0Z`} />
              <path className="dates-floor" d={`M0 ${FLOOR}H${LAST}`} />
              <path className="dates-waits" d={LINES.waits} />
              <path className="dates-buys" d={LINES.buys} />
              <path className="dates-after" d={LINES.after} />
            </svg>
            {day !== null && <i className="dates-day" style={{ left: `${across(day)}%` }} />}
            <i className="dates-dot" style={spot(LOWEST, buys.lows[LOWEST])} />
            <span className="dates-lowest" style={spot(LOWEST, buys.lows[LOWEST])}>{lowest}</span>
            <i className="dates-stem" style={{ left: `${across(SAME_FROM)}%`, height: `${down(waits.lows[SAME_FROM])}%` }} />
            <i className="dates-dot" data-safe style={spot(SAME_FROM, waits.lows[SAME_FROM])} />
            <span className="dates-same">{t("homeSame", { d: on(waits.phoneOn) })}</span>
            <Months language={language} />
          </div>
          <details className="dates-any" onToggle={(event) => setDay(event.currentTarget.open ? (day ?? LOWEST) : null)}>
            <summary>{t("homeAnyDay")} <Icon name="next" size={20} /></summary>
            {day !== null && <AnyDay t={t} language={language} day={day} onDay={setDay} names={[buysOn, waitsUntil]} />}
          </details>
        </figure>
      </div>

      <Why t={t} />
    </section>
  );
}

function Months({ language }: { language: Language }) {
  const names = useMemo(() => FIRSTS.map((first) => {
    const name = monthName(Number(dateOf(first).slice(5, 7)), language);
    return { first, name: language === "en" ? name.slice(0, 3) : name };
  }), [language]);
  return (
    <span className="dates-months">
      {names.map(({ first, name }) => <span key={first} style={{ left: `${across(first)}%` }}>{name}</span>)}
    </span>
  );
}

/** One day of the year, chosen on a slider as long as the graph above it. */
function AnyDay({ t, language, day, onDay, names }: Props & { day: number; onDay: (day: number) => void; names: [string, string] }) {
  const date = dateOf(day);
  const [ifBuys, ifWaits] = [YEARS.buys.lows[day], YEARS.waits.lows[day]];
  let moves: Move[] = movesOn(HIM, date, YEARS.waits.phoneOn).filter(({ name }) => name !== "trainPhone");
  // Today's own spending is already out of the balance.
  if (moves.length === 0 && day > 0) moves = [{ name: "trainDaily", amount: -dailySpending(HIM) }];
  const written = formatDate(date, language);
  return (
    <>
      <input
        type="range" min={0} max={LAST} value={day} aria-label={t("homeAnyDay")}
        aria-valuetext={`${written}. ${names[0]}: ${signed(ifBuys)}. ${names[1]}: ${signed(ifWaits)}`}
        onChange={(event) => onDay(event.target.valueAsNumber)}
      />
      <dl>
        <div>
          <dt>{written}</dt>
          {moves.map(({ name, amount }) => <dd key={name}>{t(name)} <b>{amount > 0 && "+"}{signed(amount)}</b></dd>)}
        </div>
        {[ifBuys, ifWaits].map((left, i) => (
          <div key={names[i]}>
            <dt>{names[i]}</dt>
            <dd className="dates-left" data-low={left < HIM.minimumBalance || undefined}>{signed(left)}</dd>
            <dd>{t(left < HIM.minimumBalance ? "trainBelow" : "trainAbove", { a: formatMoney(Math.abs(left - HIM.minimumBalance)) })}</dd>
          </div>
        ))}
      </dl>
    </>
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
