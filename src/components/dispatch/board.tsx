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

/** The next money moves, like a station board. On a phone the status goes under the name, so the roles say it is still a table. */
export function DispatchBoard({ view, rows, title, onOrder }: {
  view: AppView;
  rows: DispatchRow[];
  /** Shown above the rows. Without one, only screen readers get a name. */
  title?: string;
  onOrder: (id: string) => void;
}) {
  const { t, date, language } = view;
  const statusOf = ({ status, orderId }: DispatchRow) => {
    const papers = status === "held" ? rows.filter((row) => row.paper && row.orderId === orderId) : [];
    return papers.length
      ? t("payHeldBy", { p: papers.map(({ paper }) => t(paperNames[paper!]).toLocaleLowerCase(language)).join(", ") })
      : t(statuses[status]);
  };
  return (
    <div className="dispatch-board">
      <table role="table">
        <caption className={title ? undefined : "visually-hidden"}>{title ?? t("boardCaption")}</caption>
        <thead role="rowgroup">
          <tr role="row">
            {(["boardDate", "boardMoney", "boardRupees", "boardStatus"] as const).map((key) => (
              <th key={key} role="columnheader" scope="col">
                {t(key)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {/* A missing paper is said on the row of the order it holds up. */}
          {rows.filter(({ paper }) => !paper).map((row) => {
            const name = row.name ?? t("boardBank");
            const { orderId, amount = 0 } = row;
            return (
              <tr key={row.id} role="row" data-status={row.status}>
                <td role="cell">{row.date && date(row.date, { day: "numeric", month: "short" })}</td>
                <th role="rowheader" scope="row">
                  {orderId ? (
                    <button type="button" onClick={() => onOrder(orderId)}>
                      {name}
                    </button>
                  ) : (
                    name
                  )}
                </th>
                <td role="cell">{row.status !== "today" && amount > 0 && "+"}{formatMoney(amount)}</td>
                <td role="cell">{statusOf(row)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
