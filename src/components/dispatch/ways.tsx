import { useId, useState, type CSSProperties } from "react";
import { formatMoney } from "@/i18n";
import type { ISODate } from "@/lib/money/dates";
import { isBelowMinimum } from "@/lib/money/forecast";
import type { Dated } from "@/lib/money/types";
import type { PaymentPlan, PaymentPlans } from "@/lib/money/week-plans";
import { Button, Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import { say, wordsFor } from "../plan/words";

/** The ways that change something, with the payment they move. */
export interface PayWays {
  found: PaymentPlans;
  movable: Dated;
  ways: PaymentPlan[];
}

/** How the supplier could be paid instead. Looking at a way changes nothing. Using it shows the whole page with it. */
export function WaysCard({ view, found: { found, movable, ways }, chosen, otherTrial, onChoose }: {
  view: AppView;
  found: PayWays;
  chosen: PaymentPlan | undefined;
  /** The page is showing an amount or a date typed in, which these ways don't use. */
  otherTrial: boolean;
  onChoose: (id: string | null) => void;
}) {
  const { t, state } = view;
  const { the, short, day, weekday } = wordsFor(view);
  const [looked, setLooked] = useState<string | null>(null);
  const group = useId();
  const way = chosen ?? ways.find(({ id }) => id === looked) ?? ways.find(({ id }) => id === found.suggested) ?? ways[0];
  const { last, buyer, laterOn, plans } = found;
  const [first, second] = way.pays;
  const { left } = way.payday;
  const minimum = state.minimumBalance;
  const n = the(movable.name);
  /** In the title, a day stays on one line with its month. */
  const whole = (date: ISODate) => day(date).replaceAll(" ", "\u00a0");

  return (
    <article className="pay-ways">
      {otherTrial && <p className="pay-from-plan" role="note">{t("payFromPlan")}</p>}
      <h3>
        {second
          ? t("payParts", { n, a: formatMoney(first.amount), d: whole(first.date), b: formatMoney(second.amount), e: whole(second.date) })
          : t("payAfter", { n, a: formatMoney(first.amount), d: whole(first.date), b: buyer!.name })}
      </h3>
      {ways.length > 1 && (
        <div role="radiogroup" aria-label={t("planWays")} className="pay-pick">
          {ways.map((one) => (
            <label key={one.id}>
              <input
                type="radio"
                className="visually-hidden"
                name={group}
                checked={one.id === way.id}
                onChange={() => (chosen ? onChoose(one.id) : setLooked(one.id))}
              />
              {one.id === "parts" ? t("planTwoParts") : t("payAllOn", { d: day(one.pays[0].date) })}
            </label>
          ))}
        </div>
      )}
      <p>
        {say(
          t(left < 0 ? "payBelow" : "payLeft", { a: formatMoney(Math.abs(left)), n: short(last.name) }),
          left === minimum ? t("payExact") : !isBelowMinimum(left, minimum) && t("planKeepsMin", { m: formatMoney(minimum) }),
          buyer && laterOn && t("planNeeds", { d: day(laterOn), n: buyer.name }),
        )}
      </p>
      <Bars view={view} now={plans[0].payday.left} then={left} />
      <div className="pay-act">
        <Button look={chosen || !way.safe ? "plain" : "main"} onClick={() => onChoose(chosen ? null : way.id)}>
          {t(chosen ? "payStop" : way.safe ? "payUse" : "payPreview")}
          {!chosen && <Icon name="next" size={22} />}
        </Button>
        <span className={`safety pay-tag ${way.safe ? "is-safe" : "is-unsafe"}`}>
          <Icon name={way.safe ? "safe" : "unsafe"} size={18} />
          {t(way.safe ? "paySafeOn" : "payNotSafeOn", { d: weekday(last.date) })}
        </span>
      </div>
      {!way.safe && <p className="error">{t("payPreviewWarn")}</p>}
      <p className="small">{say(way.safe && t("planAskSupplier"), t("payOnlyShows"))}</p>
    </article>
  );
}

/** What is left after the last payment, now and with this way, against the minimum. */
function Bars({ view: { t, state }, now, then }: { view: AppView; now: number; then: number }) {
  const minimum = state.minimumBalance;
  const most = Math.max(now, then, minimum, 1);
  const share = (amount: number) => `${(100 * Math.max(0, amount)) / most}%`;
  return (
    <dl className="pay-bars" style={{ "--minimum": share(minimum) } as CSSProperties}>
      <div className="pay-minimum" data-start={minimum / most < 0.5 || undefined}>
        <dt className="visually-hidden">{t("minShort")}</dt>
        <dd>{t("minimumShort", { a: formatMoney(minimum) })}</dd>
      </div>
      {[{ name: t("payAsIs"), amount: now }, { name: t("payWith"), amount: then }].map(({ name, amount }, i) => (
        <div key={name} data-then={i === 1 || undefined} data-low={isBelowMinimum(amount, minimum) || undefined}>
          <dt>{name}</dt>
          <dd><span style={{ width: share(amount) }}>{formatMoney(amount)}</span></dd>
        </div>
      ))}
    </dl>
  );
}
