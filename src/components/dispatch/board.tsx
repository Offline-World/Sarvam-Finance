import type { TextKey } from "@/i18n";
import { formatMoney } from "@/i18n";
import type { AppView } from "../app/use-app";
import { paperNames } from "./order";
import type { DispatchRow, RowStatus } from "./rows";

const statuses: Record<RowStatus, TextKey> = {
  today: "boardToday",
  onTime: "boardOnTime",
  clears: "boardClears",
  tooLow: "boardTooLow",
  held: "boardHeld",
  missing: "boardMissing",
};

/** A plain table until Rahul's flap board is ready. That board replaces what is inside here, and nothing else on the page. */
export function DispatchBoard({ view, rows, onOrder }: {
  view: AppView;
  rows: DispatchRow[];
  onOrder: (id: string) => void;
}) {
  const { t, date } = view;
  return (
    <div className="dispatch-board">
      <table>
        <caption className="visually-hidden">{t("boardCaption")}</caption>
        <thead>
          <tr>
            {(["boardDate", "boardMoney", "boardRupees", "boardStatus"] as const).map((key) => (
              <th key={key} scope="col">
                {t(key)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const name = row.paper ? t(paperNames[row.paper]) : (row.name ?? t("boardBank"));
            const { orderId } = row;
            return (
              <tr key={row.id} data-status={row.status}>
                <td>{row.date && date(row.date, { day: "numeric", month: "short" })}</td>
                <th scope="row">
                  {orderId ? (
                    <button type="button" onClick={() => onOrder(orderId)}>
                      {name}
                    </button>
                  ) : (
                    name
                  )}
                </th>
                <td>{row.amount !== undefined && formatMoney(row.amount)}</td>
                <td>{t(statuses[row.status])}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
