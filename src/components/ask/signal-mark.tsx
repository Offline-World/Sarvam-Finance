import { CoinFlag } from "../app/coin-flag";
import type { AppView } from "../app/use-app";

/** The coin with its flag, and the word it stands for. */
export function SignalMark({ safe, t }: { safe: boolean; t: AppView["t"] }) {
  return (
    <span className="signal-mark" data-safe={safe || undefined}>
      <CoinFlag safe={safe} size={88} />
      {t(safe ? "safe" : "notSafe")}
    </span>
  );
}
