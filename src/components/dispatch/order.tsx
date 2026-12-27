import type { Ref } from "react";
import { formatMoney, type TextKey } from "@/i18n";
import type { Dated } from "@/lib/money/types";
import { markPaper, type Order } from "../app/store";
import { Button, Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import { BuyerReminderPreview } from "./buyer-reminder-preview";

export const paperNames: Record<Order["papers"][number]["kind"], TextKey> = {
  purchase_order: "paperPurchaseOrder",
  invoice: "paperInvoice",
  delivery_proof: "paperDeliveryProof",
};

/** One order: what it brings in, its papers, and which one is missing. */
export function OrderPanel({ view, order, payment, heading, onSave }: {
  view: AppView;
  order: Order;
  payment: Dated;
  heading: Ref<HTMLHeadingElement>;
  /** A paper was ticked, which is saved. Anything only being tried has to end, so the two are never mixed. */
  onSave: () => void;
}) {
  const { t, longDate } = view;
  const missing = order.papers.filter(({ status }) => status === "missing");
  return (
    <section className="panel is-padded dispatch-order">
      <div>
        <h2 ref={heading} tabIndex={-1}>
          {payment.name}
        </h2>
        <p>{t("orderFrom", { n: order.buyer, a: formatMoney(payment.amount), d: longDate(payment.date) })}</p>
        <div role="status">
          {missing.map(({ kind, owner }) => (
            <p key={kind} className="error">
              {t("orderMissing", { p: t(paperNames[kind]), n: owner })}
            </p>
          ))}
          {missing.length === 0 && <p>{t("orderReady")}</p>}
        </div>
        <BuyerReminderPreview view={view} order={order} />
      </div>
      <ul className="lines">
        {order.papers.map(({ kind, status, owner }) => {
          const have = status === "have";
          const name = t(paperNames[kind]);
          return (
            <li key={kind}>
              <span>
                <b>{name}</b>
                <small>{owner}</small>
              </span>
              <span className={`safety ${have ? "is-safe" : "is-unsafe"}`}>
                <Icon name={have ? "safe" : "unsafe"} size={18} />
                {t(have ? "paperHave" : "paperMissing")}
              </span>
              <Button
                look={have ? "link" : "main"}
                aria-label={`${t(have ? "markMissing" : "markReceived")}: ${name}`}
                onClick={() => {
                  markPaper(order.id, kind, have ? "missing" : "have", t("saved"));
                  onSave();
                }}
              >
                {t(have ? "markMissing" : "markReceived")}
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
