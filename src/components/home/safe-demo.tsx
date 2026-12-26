import { useMemo, useState } from "react";
import { formatMoney } from "@/i18n";
import { forecastSaving } from "@/lib/money/goals";
import { isBelowMinimum } from "@/lib/money/forecast";
import { SAMPLE_TODAY, sampleState } from "@/lib/money/sample";
import { BalanceChart } from "../app/balance-chart";
import { GoalList } from "../app/goal-list";
import { Safety } from "../app/ui";
import type { AppView } from "../app/use-app";
import { optionName, purchaseCards, sharedDomain } from "../ask/options";
import { PHONE, YEAR_DAYS } from "./year";

const state = sampleState(SAMPLE_TODAY);

/** What "safe" means, shown on the sample person: pick a way to pay and the days, the balance and the goals all answer. */
export function SafeDemo({ view }: { view: Pick<AppView, "t" | "date"> }) {
  const { t } = view;
  // Paying today comes first, because it shows what isn't safe.
  const cards = useMemo(() => purchaseCards(state, PHONE).sort((a, b) => Number(a.safe) - Number(b.safe)), []);
  const domain = useMemo(() => sharedDomain(state, cards), [cards]);
  const before = useMemo(() => forecastSaving(state), []);
  const [kind, setKind] = useState(cards[0].kind);
  const card = cards.find((option) => option.kind === kind)!;
  const days = card.days.slice(0, YEAR_DAYS);
  const under = days.filter((day) => isBelowMinimum(day.low, state.minimumBalance)).length;
  const values = { n: days.length, u: under, m: formatMoney(state.minimumBalance), p: formatMoney(PHONE.price) };

  return (
    <section className="safe-demo">
      <h2>{t("howTitle")}</h2>
      <p className="lead">{t("howTry", values)}</p>
      <div className="safe-choices" role="group" aria-label={t("ways")}>
        {cards.map((option) => (
          <button key={option.kind} type="button" aria-pressed={option === card} onClick={() => setKind(option.kind)}>
            {optionName(option, state, view)}
          </button>
        ))}
      </div>
      <div className="safe-tiles">
        <article className="panel is-padded safe-days">
          <div>
            <h3>{t("how1")}</h3>
            <p>{t("how1Text")}</p>
            <p className="safe-count" role="status">
              <Safety safe={card.safe} t={t} />
              {t(under > 0 ? "howUnder" : "howClear", values)}
            </p>
          </div>
          <div className="day-strip" aria-hidden="true">
            {days.map((day) => (
              <i key={day.date} data-under={isBelowMinimum(day.low, state.minimumBalance) || undefined} />
            ))}
          </div>
        </article>
        <article className="panel is-padded safe-balance">
          <h3>{t("how2")}</h3>
          <p>{t("how2Text")}</p>
          <BalanceChart view={view} state={state} days={card.days} domain={domain} height={230} />
        </article>
        <article className="panel is-padded safe-goals">
          <h3>{t("how3")}</h3>
          <p>{t("how3Text")}</p>
          <GoalList view={view} state={state} saving={card.saving} before={before} />
        </article>
      </div>
    </section>
  );
}
