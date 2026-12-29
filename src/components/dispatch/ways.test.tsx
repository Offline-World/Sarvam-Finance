import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { formatDate, translate, type TextKey, type Values } from "@/i18n";
import { sampleStateForRole } from "@/lib/money/samples";
import type { MoneyState } from "@/lib/money/types";
import { paymentPlans } from "@/lib/money/week-plans";
import type { AppView } from "../app/use-app";
import { WaysCard } from "./ways";

const shop = sampleStateForRole("business");

function card(state: MoneyState): string {
  const found = paymentPlans(state)!;
  const view = {
    state, t: (key: TextKey, values?: Values) => translate("en", key, values), language: "en", app: { mode: "sample", role: "business", orders: [] },
    date: (on: string) => formatDate(on, "en"), longDate: (on: string) => formatDate(on, "en"),
  } as unknown as AppView;
  const ways = found.plans.filter(({ id }) => id !== "now");
  return renderToStaticMarkup(<WaysCard view={view} found={{ found, movable: found.movable!, ways }} chosen={undefined} otherTrial={false} onChoose={() => {}} />);
}

it("offers a safe way to use", () => {
  expect(card(shop)).toContain("Use this plan");
  expect(card(shop)).not.toContain("Preview this unsafe plan");
});

it("only previews a way that still falls below the minimum, with a warning", () => {
  const text = card({ ...shop, balance: 20_000 });
  expect(text).toContain("Not safe on");
  expect(text).toContain("Preview this unsafe plan");
  expect(text).toContain("It still leaves you below your minimum.");
  expect(text).not.toContain("Use this plan");
});

it("never moves staff pay, even when staff are paid first", () => {
  const dated = shop.dated!.map((item) => (item.id === "payroll" ? { ...item, date: "2027-01-06" } : item));
  expect(paymentPlans({ ...shop, dated })!.movable).toBeNull();
});
