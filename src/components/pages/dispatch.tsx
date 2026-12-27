"use client";

import { useMemo, useRef, useState } from "react";
import { formatMoney } from "@/i18n";
import { addDays, addMonths, type ISODate } from "@/lib/money/dates";
import { checkDay, mostToPay, withDated } from "@/lib/money/dispatch";
import { forecast } from "@/lib/money/forecast";
import { switchRole } from "../app/store";
import { BigAmount, Button, Field, Safety } from "../app/ui";
import { useApp, type AppView } from "../app/use-app";
import { DispatchBoard } from "../dispatch/board";
import { checkUntil } from "../dispatch/check";
import { OrderPanel } from "../dispatch/order";
import { dispatchRows, usualPayday } from "../dispatch/rows";
import "../dispatch/dispatch.css";

const ADVANCE_STEP = 500;

export function DispatchPage() {
  const view = useApp();
  if (!view) return null;
  if (view.app.role === "business") return <Dispatch view={view} />;
  return (
    <div className="page stack">
      <div className="page-head">
        <h1>{view.t("dispatch")}</h1>
        <p className="lead">{view.t("dispatchOther")}</p>
      </div>
      <div>
        <Button look="main" onClick={() => switchRole("business")}>
          {view.t("dispatchOpen")}
        </Button>
      </div>
    </div>
  );
}

/** Can everyone be paid, and what is in the way? Trying a date or an amount never changes the saved numbers. */
function Dispatch({ view }: { view: AppView }) {
  const { app, state, t, date, longDate } = view;
  const heading = useRef<HTMLHeadingElement>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [paydayText, setPaydayText] = useState<string | null>(null);
  const [paidText, setPaidText] = useState("");
  const [advance, setAdvance] = useState<number | null>(null);

  // A payment dated today is already in the balance.
  const first = addDays(state.today, 1);
  const last = addMonths(state.today, 12);
  const inYear = (day: string | null): day is ISODate => day !== null && day >= first && day <= last;
  const payday = inYear(paydayText) ? paydayText : (usualPayday(state) ?? first);

  const dated = state.dated ?? [];
  const orders = app.orders.filter(({ paymentId }) => dated.some(({ id }) => id === paymentId));
  const order = orders.find(({ id }) => id === chosen) ?? orders[0];
  const payment = dated.find(({ id }) => id === order?.paymentId);
  const supplier = dated
    .filter((item) => item.direction === "out" && item.date > state.today && item.date <= payday)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const paidOn = payment && inYear(paidText) ? paidText : null;
  const paying = supplier && advance !== null ? Math.min(advance, supplier.amount) : null;

  const { trial, now, day, answer, most, atMost, paidDay } = useMemo(() => {
    const paid = paidOn && payment ? withDated(state, payment.id, { held: false, date: paidOn }) : state;
    const tried = supplier && paying !== null ? withDated(paid, supplier.id, { amount: paying }) : paid;
    const top = supplier ? mostToPay(paid, supplier.id, payday) : 0;
    return {
      trial: tried,
      now: checkDay(state, payday),
      day: checkDay(tried, payday),
      answer: checkUntil(tried, payday),
      most: top,
      atMost: supplier ? checkUntil(withDated(paid, supplier.id, { amount: top }), payday) : null,
      paidDay: paidOn ? forecast(tried, { through: paidOn }).at(-1)! : null,
    };
  }, [state, payment, supplier, payday, paidOn, paying]);
  const rows = useMemo(() => dispatchRows(trial, app.orders, payday), [trial, app.orders, payday]);

  const minimum = formatMoney(state.minimumBalance);
  /** Money that comes in later must not make an earlier gap look fine. */
  const earlier = answer.date < payday && (
    <p className="error">{t("dayEarlier", { d: longDate(answer.date), a: formatMoney(answer.short), m: minimum })}</p>
  );
  const trying = paidOn !== null || paying !== null;
  const waiting = (trial.dated ?? []).filter((item) => item.direction === "in" && item.held);
  const late = (trial.dated ?? []).filter((item) => item.direction === "in" && !item.held && item.date >= answer.date);
  const stopTrying = () => {
    setPaidText("");
    setAdvance(null);
  };
  const openOrder = (id: string) => {
    setChosen(id);
    heading.current?.focus();
    heading.current?.scrollIntoView({ block: "center" });
  };

  return (
    <div className="page stack dispatch">
      <div className="page-head">
        <h1>{t("dispatchTitle")}</h1>
        <p className="lead">{t("dispatchHelp")}</p>
      </div>
      {/* Above the board, because the board shows what is being tried as if it were true. */}
      {trying && (
        <p className="note dispatch-trying" role="status">
          <span>
            <b>{t("tryingNote")}</b>{" "}
            {[
              paidOn && payment && t("tryingPaid", { n: payment.name, d: longDate(paidOn) }),
              supplier && paying !== null && t("tryingPay", { n: supplier.name, a: formatMoney(paying) }),
            ].filter(Boolean).join(" ")}
          </span>
          <Button look="link" onClick={stopTrying}>{t("tryingStop")}</Button>
        </p>
      )}
      <div className="dispatch-top">
        <DispatchBoard view={view} rows={rows} onOrder={openOrder} />
        <div className="dispatch-answer" role="status">
          <p>{t("leftOn", { d: longDate(payday) })}</p>
          <BigAmount amount={day.left} />
          <Safety safe={answer.short === 0} t={t} />
          {earlier || (
            <p>{day.short > 0 ? t("dayShort", { a: formatMoney(day.short), m: minimum }) : t("dayClear", { m: minimum })}</p>
          )}
          {answer.short > 0 &&
            waiting.map((item) => <p key={item.id}>{t("dayHeld", { n: item.name, a: formatMoney(item.amount) })}</p>)}
          {answer.short > 0 &&
            late.map((item) => <p key={item.id}>{t("dayLate", { n: item.name, d: longDate(item.date) })}</p>)}
        </div>
      </div>

      {order && payment && <OrderPanel view={view} order={order} payment={payment} heading={heading} onSave={stopTrying} />}

      <div className="dispatch-tools">
        <section className="panel is-padded stack">
          <h2>{t("toolPayday")}</h2>
          <Field label={t("toolPaydayDate")}>
            <input
              type="date"
              min={first}
              max={last}
              value={paydayText ?? payday}
              onChange={(event) => setPaydayText(event.target.value)}
            />
          </Field>
          {paydayText !== null && !inYear(paydayText) && <p className="error" role="alert">{t("errDayRange", { a: longDate(first), b: longDate(last) })}</p>}
          <p>{t("leftOnDay", { d: longDate(payday), a: formatMoney(day.left) })}</p>
          {earlier}
        </section>

        {payment && (
          <section className="panel is-padded stack">
            <h2>{t("toolLate", { n: payment.name })}</h2>
            <Field label={t("toolLateDate")}>
              <input
                type="date"
                min={first}
                max={last}
                value={paidText}
                onChange={(event) => setPaidText(event.target.value)}
              />
            </Field>
            {paidText !== "" && !inYear(paidText) && <p className="error" role="alert">{t("errDayRange", { a: longDate(first), b: longDate(last) })}</p>}
            {paidDay ? (
              <div role="status">
                <p>{t("lateResult", { d: longDate(payday), a: formatMoney(day.left), b: formatMoney(now.left) })}</p>
                {earlier}
                <p>{t("lateEnds", { d: longDate(paidDay.date), a: formatMoney(paidDay.balance) })}</p>
              </div>
            ) : (
              <p className="muted">{t("lateHelp", { d: date(payment.date) })}</p>
            )}
          </section>
        )}

        {supplier && (
          <section className="panel is-padded stack">
            <h2>{supplier.name}</h2>
            <label className="dispatch-slider">
              <span>{t("advanceAmount")}</span>
              <b>{formatMoney(paying ?? supplier.amount)}</b>
              <input
                type="range"
                min={0}
                max={supplier.amount}
                step={ADVANCE_STEP}
                value={paying ?? supplier.amount}
                aria-valuetext={formatMoney(paying ?? supplier.amount)}
                onChange={(event) => setAdvance(Number(event.target.value))}
              />
            </label>
            {atMost && atMost.short > 0 ? (
              <p>{t("mostNothing", { d: longDate(atMost.date), m: minimum })}</p>
            ) : (
              <>
                <p>{t("mostToPay", { a: formatMoney(most), m: minimum, d: longDate(payday) })}</p>
                <div>
                  <Button onClick={() => setAdvance(most)}>{t("tryAmount", { a: formatMoney(most) })}</Button>
                </div>
              </>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
