import Link from "next/link";
import { useId, useState } from "react";
import { formatMoney } from "@/i18n";
import { checkDay, withDated } from "@/lib/money/dispatch";
import { CoinFlag } from "../app/coin-flag";
import { Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import { shopPayments } from "./pitch";

const DISCOUNTS = [0, 5, 10, 15];
const ASIDE = [0, 10, 20];

/** A shop has no monthly bills to cut here. It keeps more by paying less for stock, or by putting part of an order aside. */
export function ShopSavings({ view: { state, t, longDate } }: { view: AppView }) {
  const { supplier, lastDay, owed } = shopPayments(state);
  const [discount, setDiscount] = useState(DISCOUNTS[1]);
  const [share, setShare] = useState(ASIDE[1]);
  if (!lastDay || (!supplier && !owed)) return <p className="note">{t("planNoPayments")}</p>;
  const cheaper = supplier ? Math.round((supplier.amount * discount) / 100) : 0;
  const aside = owed ? Math.round((owed.amount * share) / 100) : 0;
  const after = checkDay(supplier ? withDated(state, supplier.id, { amount: supplier.amount - cheaper }) : state, lastDay);
  const safe = after.short === 0;
  return (
    <div className="shop-savings">
      <div>
        <p className="lead">{t("shopLead")}</p>
        {supplier && <Choice label={t("shopLess", { n: supplier.name })} from={supplier.amount} options={DISCOUNTS} chosen={discount} none={t("shopNone")} onPick={setDiscount} />}
        {owed && <Choice label={t("shopAside", { n: owed.name })} from={owed.amount} options={ASIDE} chosen={share} none={t("shopNone")} onPick={setShare} />}
        <p className="muted small">{t("shopNote")}</p>
      </div>
      <section className="shop-result" aria-live="polite">
        <CoinFlag safe={safe} size={130} />
        <h2>
          {t("shopKept")} <b>{formatMoney(cheaper + aside)}</b>
        </h2>
        <p>
          {t("factLeft", { d: longDate(lastDay) })}: <b>{formatMoney(after.left)}</b>
        </p>
        <p className={safe ? "is-safe" : "is-unsafe"}>
          <Icon name={safe ? "safe" : "unsafe"} size={20} /> {safe ? t("pitchSafe") : t("pitchShort", { a: formatMoney(after.short) })}
        </p>
        <Link className="button button-main" href="/dispatch">
          {t("bizSeeOrder")}
          <Icon name="next" size={22} />
        </Link>
      </section>
    </div>
  );
}

function Choice({ label, from, options, chosen, none, onPick }: {
  label: string;
  from: number;
  options: number[];
  chosen: number;
  none: string;
  onPick: (percent: number) => void;
}) {
  const name = useId();
  return (
    <fieldset className="shop-choice">
      <legend>{label}</legend>
      {options.map((percent) => (
        <label key={percent}>
          <input type="radio" className="visually-hidden" name={name} checked={percent === chosen} onChange={() => onPick(percent)} />
          <b>{percent === 0 ? none : `${percent}%`}</b>
          {percent > 0 && <span>{formatMoney(Math.round((from * percent) / 100))}</span>}
        </label>
      ))}
    </fieldset>
  );
}
