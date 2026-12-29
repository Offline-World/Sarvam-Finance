import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CSSProperties } from "react";
import { formatMoney } from "@/i18n";
import type { Day } from "@/lib/money/forecast";
import { compareSlowWeek } from "@/lib/money/slow-week";
import { CoinFlag } from "../app/coin-flag";
import type { spendingRoom } from "../app/plan";
import { newId, update } from "../app/store";
import { BigAmount, Button, Icon, Safety } from "../app/ui";
import type { AppView } from "../app/use-app";
import { dayName } from "./coming";

export type Room = ReturnType<typeof spendingRoom>;

/** The question everyone opens this page with, and its answer. */
export function Answer({ view, room, safe }: { view: AppView; room: Room; safe: boolean }) {
  const { state, t } = view;
  const router = useRouter();
  const free = formatMoney(room.free);
  // The same form that Ask and Plan open.
  const logExpense = () => {
    update((draft) => {
      draft.turns.push({
        id: newId(),
        question: t("logExpense"),
        mentions: [],
        state,
        language: view.language,
        result: { tool: "expense", draft: { amount: 0, category: "eating-out", date: state.today } },
      });
    });
    router.push("/ask");
  };
  return (
    <section className="today-answer">
      <h1>{t("todayAsk")}</h1>
      <div className="today-amount" style={{ "--letters": free.length } as CSSProperties}>
        <BigAmount amount={room.free} />
      </div>
      <p className="today-why">
        {room.free > 0
          ? t("todayCan", { a: free, d: dayName(view, room.neededUntil) })
          : `${t("todayNone")} ${room.neededUntil > state.today ? t("todayNeeded", { d: dayName(view, room.neededUntil) }) : ""}`}
        {room.free > 0 && room.laterWarning && (
          <> {t("spendWarning", { l: formatMoney(room.laterWarning.amount), d: dayName(view, room.laterWarning.date) })}</>
        )}
      </p>
      <Button look="main" className="today-add" onClick={logExpense}>
        <Icon name="add" size={24} />
        {t("todayAdd")}
      </Button>
      {safe && <CoinFlag safe size={330} />}
    </section>
  );
}

/** What to look out for. The plan itself comes first, then a rider's week with less work. */
export function warningFor({ app, state }: AppView, unsafe: Day | undefined) {
  if (unsafe) return { kind: "unsafe" as const, date: unsafe.date, left: Math.floor(unsafe.low) };
  const slow = app.role === "delivery" ? compareSlowWeek(state)?.slow : undefined;
  if (slow?.firstShort) return { kind: "slow" as const, date: slow.tightest.date, left: Math.floor(slow.tightest.left) };
  return null;
}

/** The day money runs short, how short it is, and where to fix it. */
export function Warning({ view, warning }: { view: AppView; warning: NonNullable<ReturnType<typeof warningFor>> }) {
  const { app, state, t } = view;
  const { kind, date, left } = warning;
  const d = dayName(view, date);
  const isShop = app.role === "business";
  const held = kind === "unsafe" ? (state.dated ?? []).filter((item) => item.held && item.direction === "in" && item.date > state.today) : [];
  const line = kind === "slow" ? "todaySlow" : date === state.today ? "todayLow" : "todayFall";
  return (
    <section className="today-warning" aria-labelledby="today-warning">
      <CoinFlag safe={false} size={150} />
      <div>
        <Safety safe={false} t={t} />
        <h2 id="today-warning">
          {t(line, { d })} <b>{formatMoney(left)}</b>
        </h2>
        <p>{t("todayBelow", { a: formatMoney(state.minimumBalance - left), m: formatMoney(state.minimumBalance) })}</p>
        {held.slice(0, 1).map(({ id, name, amount }) => <p key={id}>{t("dayHeld", { n: name, a: formatMoney(amount) })}</p>)}
        {kind === "unsafe" && !isShop && <p>{t("planUnsafeHelp")}</p>}
      </div>
      <p className="today-fix">
        <Link className="button button-main" href={isShop ? "/dispatch" : "/plan"}>
          {t(kind === "slow" ? "todaySlowPlan" : isShop ? "bizSeeOrder" : "openPlan")}
          <Icon name="next" size={22} />
        </Link>
        {kind === "unsafe" && (
          <Link className="button" href={isShop ? "/plan" : "/savings"}>{t(isShop ? "todayWays" : "openSavings")}</Link>
        )}
      </p>
    </section>
  );
}
