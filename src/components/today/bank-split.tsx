import type { CSSProperties } from "react";
import { formatMoney } from "@/i18n";
import { Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import type { Room } from "./answer";
import { dayName } from "./coming";

/** Where the money in the bank goes: what is needed, the minimum, and what is free. Or how much is missing. */
export function BankSplit({ view, room }: { view: AppView; room: Room }) {
  const { t } = view;
  const { balance, needed, minimum, free } = room;
  const short = needed + minimum - balance;
  const parts = (short > 0
    ? [
        { kind: "needed", amount: Math.max(0, balance), name: t("todayHave") },
        { kind: "short", amount: short, name: t("todayMissing") },
      ]
    : [
        { kind: "needed", amount: needed, name: t("neededUntil", { d: dayName(view, room.neededUntil) }) },
        { kind: "minimum", amount: minimum, name: t("todayKept") },
        { kind: "free", amount: free, name: t("free") },
      ]
  ).filter(({ amount }) => amount > 0);
  return (
    <section className="bank-split" aria-labelledby="bank-split">
      <h2 id="bank-split">{t("todayBank", { a: formatMoney(balance) })}</h2>
      {short > 0 && <p>{t("todayNeeds", { a: formatMoney(needed + minimum), d: dayName(view, room.neededUntil) })}</p>}
      <div className="bank-line" aria-hidden="true">
        {parts.map(({ kind, amount }) => <i key={kind} data-kind={kind} style={{ flexGrow: amount }} />)}
      </div>
      <dl>
        {parts.map(({ kind, amount, name }) => (
          <div key={kind} data-kind={kind} style={{ "--part": amount } as CSSProperties}>
            <dt>{name}</dt>
            <dd>{kind === "short" && <Icon name="unsafe" size={24} />}{formatMoney(amount)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
