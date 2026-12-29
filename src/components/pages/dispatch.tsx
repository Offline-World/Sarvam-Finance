"use client";

import { useMemo, useRef, useState } from "react";
import { formatMoney } from "@/i18n";
import { addDays, addMonths, type ISODate } from "@/lib/money/dates";
import { checkDay, isStaffPay, mostToPay, withDated } from "@/lib/money/dispatch";
import { forecast } from "@/lib/money/forecast";
import { isHeld } from "@/lib/money/orders";
import { paymentPlans } from "@/lib/money/week-plans";
import { CoinFlag } from "../app/coin-flag";
import { switchRole } from "../app/store";
import { BigAmount, Button, Field } from "../app/ui";
import { useApp, type AppView } from "../app/use-app";
import { DispatchBoard } from "../dispatch/board";
import { checkUntil } from "../dispatch/check";
import { useChosenWay } from "../dispatch/chosen-way";
import { PayHero } from "../dispatch/hero";
import { OrderPanel } from "../dispatch/order";
import { dispatchRows, usualPayday } from "../dispatch/rows";
import { WaysCard, type PayWays } from "../dispatch/ways";
import { say, wordsFor } from "../plan/words";
import "../dispatch/dispatch.css";
import "../dispatch/pay.css";

const ADVANCE_STEP = 500;
const BOARD_ROWS = 7;

export function DispatchPage() {
  const view = useApp();
  if (view.app.role === "business") return <Dispatch view={view} />;
  return (
    <div className="page dispatch">
      <PayHero>
        <h1>{view.t("dispatch")}</h1>
        <p className="pay-why">{view.t("dispatchOther")}</p>
        <Button look="main" onClick={() => switchRole("business")}>
          {view.t("dispatchOpen")}
        </Button>
      </PayHero>
    </div>
  );
}

/** Can everyone be paid, and what is in the way? Trying a way, a date or an amount never changes the saved numbers. */
function Dispatch({ view }: { view: AppView }) {
  const { app, state, t, date, longDate } = view;
  const { the, short, weekday, day: shortDate } = wordsFor(view);
  const heading = useRef<HTMLHeadingElement>(null);
  const [wanted, setWay] = useChosenWay();
  const [chosen, setChosen] = useState<string | null>(null);
  const [paydayText, setPaydayText] = useState<string | null>(null);
  const [typedPaid, setTypedPaid] = useState("");
  const [typedAdvance, setTypedAdvance] = useState<number | null>(null);

  const pay = useMemo((): PayWays | null => {
    const found = paymentPlans(state);
    const ways = found?.plans.filter(({ id }) => id !== "now") ?? [];
    return found?.movable && ways.length ? { found, movable: found.movable, ways } : null;
  }, [state]);
  const way = pay?.ways.find(({ id }) => id === wanted);
  // A ready-made way and the person's own dates and amounts are never mixed: whichever was picked last counts.
  const paidText = way ? "" : typedPaid;
  const advance = way ? null : typedAdvance;
  const setPaidText = (text: string) => {
    if (way) setWay(null);
    setTypedPaid(text);
  };
  const setAdvance = (amount: number | null) => {
    if (way) setWay(null);
    setTypedAdvance(amount);
  };

  // A payment dated today is already in the balance.
  const first = addDays(state.today, 1);
  const yearEnd = addMonths(state.today, 12);
  const inYear = (day: string | null): day is ISODate => day !== null && day >= first && day <= yearEnd;
  const payday = inYear(paydayText) ? paydayText : (usualPayday(state) ?? first);

  const dated = state.dated ?? [];
  const orders = app.orders.filter(({ paymentId }) => dated.some(({ id }) => id === paymentId));
  const order = orders.find(({ id }) => id === chosen) ?? orders[0];
  const payment = dated.find(({ id }) => id === order?.paymentId);
  const supplier = dated
    .filter((item) => item.direction === "out" && !isStaffPay(item) && item.date > state.today && item.date <= payday)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const paidOn = payment && inYear(paidText) ? paidText : null;
  const paying = supplier && advance !== null ? Math.min(advance, supplier.amount) : null;

  const { trial, now, day, answer, most, atMost, paidDay } = useMemo(() => {
    const paid = paidOn && payment ? withDated(state, payment.id, { held: false, date: paidOn }) : state;
    const tried = way ? way.state : supplier && paying !== null ? withDated(paid, supplier.id, { amount: paying }) : paid;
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
  }, [state, payment, supplier, payday, paidOn, paying, way]);
  const rows = useMemo(() => dispatchRows(trial, app.orders, payday, BOARD_ROWS), [trial, app.orders, payday]);

  const minimum = formatMoney(state.minimumBalance);
  const safe = answer.short === 0;
  // The year only matters for a day someone picked far away.
  const near = (one: ISODate) => (one <= addMonths(state.today, 2) ? shortDate(one) : longDate(one));
  /** Money that comes in later must not make an earlier gap look fine. */
  const earlier = answer.date < payday && t("dayEarlier", { d: near(answer.date), a: formatMoney(answer.short), m: minimum });
  const trying = way !== undefined || paidOn !== null || paying !== null;
  const income = (trial.dated ?? []).filter((item) => item.direction === "in" && item.id !== payment?.id);
  const waiting = safe ? [] : income.filter((item) => item.held);
  const late = safe ? [] : income.filter((item) => !item.held && item.date >= answer.date);
  const due = (state.dated ?? []).find((item) => item.direction === "out" && item.date === payday);
  const comesLate = !safe && payment && due && payment.date > payday &&
    t("payTooLate", { d: near(payday), n: short(due.name) });
  const canDo = pay !== null || app.orders.some(isHeld);

  const stopTyped = () => {
    setTypedPaid("");
    setTypedAdvance(null);
  };
  const chooseWay = (id: string | null) => {
    stopTyped();
    setWay(id);
  };
  const openOrder = (id: string) => {
    setChosen(id);
    heading.current?.focus();
    heading.current?.scrollIntoView({ block: "center" });
  };

  return (
    <div className="page dispatch">
      <PayHero>
        <h1>{t("planPayAsk", { w: weekday(payday), d: near(payday) })}</h1>
        <div className="pay-verdict" data-safe={safe} role="status">
          <CoinFlag safe={safe} size={216} />
          <p className="pay-answer">{t(safe ? "payYes" : "payNotYet")}</p>
          <p className="pay-why">
            {earlier || (day.short > 0
              ? t("payWould", { a: formatMoney(day.short) })
              : t(rows.length > 1 ? "dayClear" : "planNoPayments", { m: minimum }))}
          </p>
        </div>
        {trying && (
          <p className="pay-trying">
            <span>
              {say(
                t("tryingNote"),
                way && pay?.found.buyer && pay.found.laterOn && t("planNeeds", { d: near(pay.found.laterOn), n: pay.found.buyer.name }),
                paidOn && payment && t("tryingPaid", { n: payment.name, d: near(paidOn) }),
                supplier && paying !== null && t("tryingPay", { n: supplier.name, a: formatMoney(paying) }),
              )}
            </span>
            <Button look="link" onClick={() => chooseWay(null)}>{t("tryingStop")}</Button>
          </p>
        )}
      </PayHero>

      {(pay || order) && (
        <section className="pay-todo">
          <h2>{t(canDo ? "payToDo" : "planOwed")}</h2>
          <div className="pay-cards">
            {pay && <WaysCard view={view} found={pay} chosen={way} otherTrial={paidOn !== null || paying !== null} onChoose={chooseWay} />}
            {order && payment && (
              <OrderPanel view={view} order={order} payment={payment} tooLate={comesLate} heading={heading} onSave={stopTyped} />
            )}
          </div>
        </section>
      )}

      <section className="pay-next">
        <DispatchBoard view={view} rows={rows} title={t(trying ? "payTryingBoard" : "payNothingChanges")} onOrder={openOrder} />
        <div className="pay-side">
          <div>
            <h2>{t("leftOn", { d: near(payday) })}</h2>
            <BigAmount amount={day.left} />
            <p>{t("payMinimum", { a: minimum })}</p>
            {waiting.map((item) => <p key={item.id}>{t("dayHeld", { n: item.name, a: formatMoney(item.amount) })}</p>)}
            {late.map((item) => <p key={item.id}>{t("dayLate", { n: item.name, d: near(item.date) })}</p>)}
          </div>
          {/* One open at a time, so the board is not left beside a long empty column. */}
          <div className="pay-tools">
            <details name="pay-tools">
              <summary>{t("toolPayday")}</summary>
              <div>
                <Field label={t("toolPaydayDate")}>
                  <input
                    type="date"
                    min={first}
                    max={yearEnd}
                    value={paydayText ?? payday}
                    onChange={(event) => setPaydayText(event.target.value)}
                  />
                </Field>
                {paydayText !== null && !inYear(paydayText) && <p className="error" role="alert">{t("errDayRange", { a: longDate(first), b: longDate(yearEnd) })}</p>}
                <p>{t("leftOnDay", { d: near(payday), a: formatMoney(day.left) })}</p>
                {earlier && <p className="error">{earlier}</p>}
              </div>
            </details>

            {payment && (
              <details name="pay-tools">
                <summary>{t("toolLate", { n: payment.name })}</summary>
                <div>
                  <Field label={t("toolLateDate")}>
                    <input
                      type="date"
                      min={first}
                      max={yearEnd}
                      value={paidText}
                      onChange={(event) => setPaidText(event.target.value)}
                    />
                  </Field>
                  {paidText !== "" && !inYear(paidText) && <p className="error" role="alert">{t("errDayRange", { a: longDate(first), b: longDate(yearEnd) })}</p>}
                  {paidDay ? (
                    <div role="status">
                      <p>{t("lateResult", { d: near(payday), a: formatMoney(day.left), b: formatMoney(now.left) })}</p>
                      {earlier && <p className="error">{earlier}</p>}
                      <p>{t("lateEnds", { d: near(paidDay.date), a: formatMoney(paidDay.balance) })}</p>
                    </div>
                  ) : (
                    <p className="muted">{t("lateHelp", { d: date(payment.date) })}</p>
                  )}
                </div>
              </details>
            )}

            {supplier && (
              <details name="pay-tools">
                <summary>{t("payOtherAmount", { n: the(supplier.name) })}</summary>
                <div>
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
                    <p>{t("mostNothing", { d: near(atMost.date), m: minimum })}</p>
                  ) : (
                    <>
                      <p>{t("mostToPay", { a: formatMoney(most), m: minimum, d: near(payday) })}</p>
                      <Button onClick={() => setAdvance(most)}>{t("tryAmount", { a: formatMoney(most) })}</Button>
                    </>
                  )}
                </div>
              </details>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
