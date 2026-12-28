import Link from "next/link";
import { useMemo } from "react";
import { formatMoney } from "@/i18n";
import type { ISODate } from "@/lib/money/dates";
import { Button, Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import { comingUp } from "./coming";

const ROWS = 5;

/** The next few payments in and out, on the station board. */
export function NextUp({ view: { state, t, date }, onOpen }: { view: AppView; onOpen: (day?: ISODate) => void }) {
  const rows = useMemo(() => comingUp(state, ROWS), [state]);
  return (
    <section className="next-up" aria-labelledby="next-up">
      <div>
        <h2 id="next-up">{t("todayNext")}</h2>
        <Button look="link" onClick={() => onOpen(rows[0]?.date)}>{t("todayOpenCalendar")}</Button>
      </div>
      {rows.length > 0 ? (
        <ul>
          {rows.map(({ id, date: on, name, direction, amount, held }) => (
            <li key={id} data-kind={held ? "held" : direction}>
              <span>{date(on, { day: "numeric", month: "short" })}</span>
              <span>
                {name ?? t("toGoals")}
                {held && <small><Icon name="unsafe" size={16} /> {t("boardHeld")}</small>}
              </span>
              <b>{held ? "" : direction === "in" ? "+" : "−"}{formatMoney(amount)}</b>
            </li>
          ))}
        </ul>
      ) : (
        <p>{t("todayNothingNext")} <Link href="/plan">{t("addBill")}</Link></p>
      )}
    </section>
  );
}
