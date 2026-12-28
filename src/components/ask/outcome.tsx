import { formatMoney } from "@/i18n";
import type { MoneyState } from "@/lib/money/types";
import type { BalancePoint } from "@/lib/money/safety";
import { isBelowMinimum } from "@/lib/money/forecast";
import { CoinFlag } from "../app/coin-flag";
import type { AppView } from "../app/use-app";

interface OutcomeProps {
  view: AppView;
  safe: boolean;
  title: string;
  /** The tightest day, and what is in the account on it. */
  lowest: BalancePoint;
  state: Pick<MoneyState, "minimumBalance">;
  /** For a purchase: the tightest day is counted from the day it is paid. */
  afterPaying?: boolean;
  /** Said when that day keeps the minimum. */
  note?: string;
}

/** One way things can go: the coin with its flag, and what is left on the tightest day. */
export function Outcome({ view: { t, longDate }, safe, title, lowest, state, afterPaying, note }: OutcomeProps) {
  const amount = Math.floor(lowest.amount);
  const d = longDate(lowest.date);
  const kept = !isBelowMinimum(lowest.amount, state.minimumBalance);
  const why = kept && afterPaying
    ? [t("tightestOn", { d }), note].filter(Boolean).join(" ")
    : t(amount < 0 ? "runsOut" : "belowMinimum", { d, m: formatMoney(state.minimumBalance) });
  return (
    <div className="outcome" data-safe={safe || undefined}>
      <CoinFlag safe={safe} />
      <div>
        <h3>{title}</h3>
        <p className="outcome-amount">{amount < 0 ? formatMoney(amount) : t("amountLeft", { a: formatMoney(amount) })}</p>
        <p>{why}</p>
      </div>
    </div>
  );
}
