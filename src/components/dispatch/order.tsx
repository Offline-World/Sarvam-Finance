import Link from "next/link";
import type { Ref } from "react";
import { formatMoney, type TextKey } from "@/i18n";
import { missingPapers } from "@/lib/money/orders";
import type { Dated } from "@/lib/money/types";
import { markPaper, type Order } from "../app/store";
import { Button, Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import { wordsFor } from "../plan/words";
import { BuyerReminderPreview } from "./buyer-reminder-preview";

export const paperNames: Record<Order["papers"][number]["kind"], TextKey> = {
  purchase_order: "paperPurchaseOrder",
  invoice: "paperInvoice",
  delivery_proof: "paperDeliveryProof",
};

/** One order: what it brings in, its papers, and which one is missing. */
export function OrderPanel({ view, order, payment, tooLate, heading, onSave }: {
  view: AppView;
  order: Order;
  payment: Dated;
  /** Why this money can't help, when it comes after the day it is needed. */
  tooLate?: string | false;
  heading: Ref<HTMLHeadingElement>;
  /** A paper was ticked, which is saved. A date or an amount only being tried has to end, so the two are never mixed. */
  onSave: () => void;
}) {
  const { t, language } = view;
  const { day } = wordsFor(view);
  const missing = missingPapers(order);
  const [first] = missing;
  const title = missing.length === 1
    ? t("payGetPaper", { p: t(paperNames[first.kind]).toLocaleLowerCase(language), n: payment.name })
    : missing.length > 1 ? t("payGetPapers", { n: payment.name }) : payment.name;
  return (
    <article className="pay-order">
      <h3 ref={heading} tabIndex={-1}>{title}</h3>
      <p>{t("orderFrom", { n: order.buyer, a: formatMoney(payment.amount), d: day(payment.date) })}</p>
      <p role="status">{t(first ? "payHeldUntil" : "orderReady")}</p>
      {tooLate && <p>{tooLate}</p>}
      <ul>
        {order.papers.map(({ kind, status, owner }) => {
          const have = status === "have";
          const name = t(paperNames[kind]);
          return (
            <li key={kind}>
              <span>
                {name}
                <small>{have ? owner : t("payAsk", { n: owner })}</small>
              </span>
              <span className={`safety ${have ? "is-safe" : "is-unsafe"}`}>
                <Icon name={have ? "safe" : "unsafe"} size={18} />
                {t(have ? "paperHave" : "paperMissing")}
              </span>
              <Button
                look={have ? "link" : "plain"}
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
      {first && <Link href="/papers" className="pay-link">{t("payAddPaper")}</Link>}
      <BuyerReminderPreview view={view} order={order} />
    </article>
  );
}
