import { useMemo, useState } from "react";
import { formatMoney } from "@/i18n";
import { forecast } from "@/lib/money/forecast";
import { cashFlowSafety } from "@/lib/money/safety";
import { firstUnsafeDay, lastKnownDay } from "../app/plan";
import { update } from "../app/store";
import { Button, Field, isTooLarge, readNumber, Safety } from "../app/ui";
import type { AppView } from "../app/use-app";
import { wordsFor } from "./words";

const STEP = 500;
const ROUND = 5_000;

/** The balance the person never wants to go below. Sliding shows what is free before anything is saved. */
export function MinimumCard({ view }: { view: AppView }) {
  const { app, state, t } = view;
  const last = lastKnownDay(app, state);
  const saved = app.core.minimumBalance;
  const [minimum, setMinimum] = useState(saved);
  const trial = useMemo(() => ({ ...state, minimumBalance: minimum }), [state, minimum]);
  const safe = useMemo(() => !firstUnsafeDay(trial, forecast(trial)), [trial]);
  const [wrong, setWrong] = useState<"errMinimum" | "errTooLarge" | null>(null);
  // The slider shows the most it can, and the box takes the rest.
  const typed = (text: string) => {
    const amount = readNumber(text);
    setWrong(isTooLarge(text) ? "errTooLarge" : amount >= 0 ? null : "errMinimum");
    if (amount >= 0) setMinimum(Math.round(amount));
  };
  const max = Math.ceil(Math.max(20_000, saved * 1.5) / ROUND) * ROUND;
  return (
    <section className="panel number-card minimum" id="minimum">
      <h3>{t("planNever")}</h3>
      <div className="minimum-row">
        <p className="minimum-amount">{formatMoney(minimum)}</p>
        <Field label={t("planTypeAmount")}>
          <input
            inputMode="numeric"
            key={minimum}
            defaultValue={minimum.toLocaleString("en-IN")}
            onBlur={(event) => typed(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") typed(event.currentTarget.value);
            }}
          />
        </Field>
      </div>
      <p>{t("planNeverHelp")}</p>
      <label>
        <span className="muted small">{t("planSlide")}</span>
        <input
          type="range"
          min={0}
          max={max}
          // Any amount can be typed, so the slider has to be able to stand on it.
          step={1}
          value={Math.min(minimum, max)}
          aria-valuetext={formatMoney(minimum)}
          onChange={(event) => {
            setWrong(null);
            const to = Number(event.target.value);
            // An arrow key moves by one, and sliding by many. Both land on a round amount.
            const next = Math.abs(to - minimum) > 1 ? Math.round(to / STEP) : to > minimum ? Math.floor(minimum / STEP) + 1 : Math.ceil(minimum / STEP) - 1;
            setMinimum(Math.min(max, Math.max(0, next * STEP)));
          }}
        />
      </label>
      <p className="error" role="alert">{wrong && t(wrong)}</p>
      <dl aria-live="polite">
        <div>
          <dt>{t("free")}</dt>
          <dd>{formatMoney(cashFlowSafety(trial).safeSpendingToday)}</dd>
        </div>
        <div>
          <dt>{last ? wordsFor(view).day(last) : t("next12")}</dt>
          <dd>
            <Safety safe={safe} t={t} />
          </dd>
        </div>
      </dl>
      {minimum !== saved && (
        <div className="row">
          <Button
            look="main"
            onClick={() =>
              update((draft) => {
                draft.core.minimumBalance = minimum;
              }, t("saved"))
            }
          >
            {t("keepMinimum", { a: formatMoney(minimum) })}
          </Button>
          <Button look="link" onClick={() => setMinimum(saved)}>
            {t("cancel")}
          </Button>
        </div>
      )}
    </section>
  );
}
