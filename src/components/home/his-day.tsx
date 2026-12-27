import Image from "next/image";
import { formatDate, formatMoney, type Language } from "@/i18n";
import type { AppView } from "../app/use-app";
import manRelieved from "../../../public/home/man-relieved.webp";
import manWorried from "../../../public/home/man-worried.webp";
import { dailySpending, dateOf, HIM, movesOn, YEARS, type Choice, type Move } from "./his-year";
import { below, signed } from "./year-graph";
import "./his-day.css";

const SIZES = "(max-width: 899px) 200px, 260px";

interface Props {
  t: AppView["t"];
  language: Language;
  day: number;
  choice: Choice;
}

/** The man himself on one day of the year: how he feels about it, what is left in his bank, and what came or went. */
export function HisDay({ t, language, day, choice }: Props) {
  const { lows, phoneOn } = YEARS[choice];
  const left = lows[day];
  const low = left < HIM.minimumBalance;
  let moves: Move[] = movesOn(HIM, dateOf(day), phoneOn);
  // Today's own spending is already out of the balance.
  if (moves.length === 0 && day > 0) moves = [{ name: "trainDaily", amount: -dailySpending(HIM) }];
  const income = moves.reduce((sum, { amount }) => sum + Math.max(0, amount), 0);

  return (
    <div className="his-day" data-low={low || undefined}>
      {/* The worried picture never fades, so he can't be seen through while his face changes. */}
      <div className="his-face" aria-hidden="true">
        <Image src={manWorried} alt="" sizes={SIZES} />
        <Image src={manRelieved} alt="" sizes={SIZES} />
      </div>
      <div className="his-money">
        <p className="his-date">{formatDate(dateOf(day), language)}</p>
        <p className="his-left">{signed(left)}</p>
        <p>{t("trainBank")}</p>
      </div>
      <div className="his-moves">
        <p className="his-state">{below(t, left)}</p>
        <ul>
          {moves.map(({ name, amount }) => (
            <li key={name}>{t(name)} <b>{amount > 0 && "+"}{signed(amount)}</b></li>
          ))}
          {moves.length === 0 && <li>{t("trainNoPhone")}</li>}
          {/* The figure is what he has before the money comes in, which is the tightest moment of the day. */}
          {income > 0 && <li>{t("trainThen", { a: formatMoney(left + income) })}</li>}
        </ul>
      </div>
    </div>
  );
}
