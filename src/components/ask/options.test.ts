import { expect, it } from "vitest";
import { formatDate, translate } from "@/i18n";
import { sampleState } from "@/lib/money/sample";
import type { MoneyState } from "@/lib/money/types";
import type { AppView } from "../app/use-app";
import { optionDetail, purchaseCards, purchaseVerdict } from "./options";

const sample = sampleState("2026-12-26");
const state: MoneyState = {
  ...sample,
  balance: 5_000,
  recurring: [{ ...sample.recurring[0], amount: 10_000, endsOn: "2027-01-01" }],
  dated: [{ id: "bill", name: "Bill", direction: "out", amount: 3_000, date: "2027-05-01" }],
  habits: [],
  monthlySaving: 0,
};
const request = { price: 9_000, cheaperPrice: 8_000, allowCuts: false };
const view: Pick<AppView, "t" | "longDate"> = {
  t: (key, values) => translate("en", key, values),
  longDate: (date) => formatDate(date, "en"),
};
const warning = "It could drop to ₹4,000 on 1 May 2027.";

it("shows the shortfall in the tile even though the cheaper option passes its safety window", () => {
  const [best] = purchaseCards(state, request);
  expect(best).toMatchObject({
    kind: "cheaper",
    safe: true,
    safeThrough: "2027-04-02",
    laterWarning: { date: "2027-05-01", amount: 4_000 },
  });
  const detail = optionDetail(best, request.price, view);
  expect(detail).toContain("Pause goal savings for 1 month");
  expect(detail).toContain("until at least 2 April 2027");
  expect(detail).toContain(warning);
});

it("keeps both the purchase date and the shortfall in the later cheaper verdict", () => {
  const [, reason] = purchaseVerdict(state, purchaseCards(state, request), view);
  expect(reason).toContain("Buy it on 2 January 2027.");
  expect(reason).toContain(warning);
});

it("keeps the ordinary tile and verdict copy when there is no later shortfall", () => {
  const withoutBill = { ...state, dated: [] };
  const cards = purchaseCards(withoutBill, request);
  expect(cards[0]).toMatchObject({ kind: "cheaper", laterWarning: null });
  expect(optionDetail(cards[0], request.price, view)).toBe("Pause goal savings for 1 month");
  const [, reason] = purchaseVerdict(withoutBill, cards, view);
  expect(reason).toContain("Buy it on 2 January 2027.");
  expect(reason).not.toContain("It could drop");
});
