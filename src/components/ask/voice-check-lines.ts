import { formatMoney } from "@/i18n";
import type { Order } from "@/lib/money/orders";
import type { MoneyState } from "@/lib/money/types";
import type { AppView } from "../app/use-app";
import type { CardEvent } from "./live";
import type { DispatchInputs, ExpenseDraft } from "./understand";

type Words = Pick<AppView, "t" | "date">;

/** These are the tool inputs and the plan snapshot sent with the question. */
export function voiceCheckLines(
  { tool, inputs, referenceDate }: CardEvent,
  { state, orders }: { state: MoneyState; orders: Order[] },
  { t, date }: Words,
): string[] {
  const day = (on: string) => date(on, { weekday: "short", day: "numeric", month: "short" });
  const line = (name: string, on: string, amount: number) => [name, day(on), formatMoney(amount)].join(" · ");
  switch (tool) {
    case "check_purchase": {
      const { price, payOn } = inputs as { price: number; payOn?: string };
      return [line(t("boardPay"), payOn ?? referenceDate, price)];
    }
    case "plan_break": {
      const { amount, date } = inputs as { amount: number; date: string };
      return [line(t("boardPay"), date, amount)];
    }
    case "draft_expense": {
      const draft = inputs as unknown as ExpenseDraft;
      return [line(t("voiceCheckSpent"), draft.date, draft.amount)];
    }
    case "check_dispatch": {
      const { changes } = inputs as DispatchInputs;
      if (!changes?.length) return [];
      const payments = new Map(state.dated?.map((payment) => [payment.id, payment]));
      return changes.map(({ id, date, amount, released }) => {
        const payment = payments.get(id);
        if (!payment) throw new Error(`The voice check couldn't find the plan payment ${id}`);
        const change = {
          ...payment,
          date: date ?? payment.date,
          amount: amount ?? payment.amount,
          held: released === undefined ? payment.held : !released,
        };
        payments.set(id, change);
        const order = orders.find(({ paymentId }) => paymentId === id);
        const name = order ? t("voiceCheckOrder", { n: order.id }) : payment.name;
        const d = day(change.date);
        const schedule = change.held ? `${t("boardHeld")} · ${d}`
          : t(change.direction === "in" ? "voiceCheckPays" : "voiceCheckPayOn", { d });
        return [name, schedule, formatMoney(change.amount)].join(" · ");
      });
    }
    default:
      return [];
  }
}
