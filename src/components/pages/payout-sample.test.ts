import { beforeEach, expect, it, vi } from "vitest";
import { formatDate, translate } from "@/i18n";
import { checkDay } from "@/lib/money/dispatch";
import { forecast } from "@/lib/money/forecast";
import { partsDiffer } from "@/lib/money/payout";
import { SAMPLE_TODAY } from "@/lib/money/sample";
import { SLOW_WEEK_PAYOUT, deliverySampleState } from "@/lib/money/samples";

let saved: Map<string, string>;
beforeEach(() => {
  saved = new Map([["sarvam-finance-role", "delivery"]]);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
  });
});

const words = {
  t: (key: Parameters<typeof translate>[1], values?: Parameters<typeof translate>[2]) => translate("en", key, values),
  longDate: (date: string) => formatDate(date, "en", { day: "numeric", month: "long" }),
};

it("is a made-up statement whose parts add up to the slow week's payout", async () => {
  const { samplePayoutPaper } = await import("./payout-papers");
  const paper = samplePayoutPaper();
  expect(paper).toMatchObject({ sample: true, status: "needs_review", read: false });
  const { grossEarnings, incentives, deductions, netPayout, payoutDate } = paper.fields;
  expect(Number(netPayout)).toBe(SLOW_WEEK_PAYOUT);
  expect(payoutDate).toBe("2026-12-28");
  expect(
    partsDiffer({
      gross: Number(grossEarnings),
      incentives: Number(incentives),
      deductions: Number(deductions),
      net: Number(netPayout),
    }),
  ).toBe(false);
});

it("turns the rider's plan into exactly the slow week once it is confirmed", async () => {
  const store = await import("../app/store");
  const papers = await import("./payout-papers");
  const { moneyState } = await import("../app/plan");
  const state = () => moneyState(store.getApp());
  const usual = forecast(state());

  const paper = papers.samplePayoutPaper();
  store.update((draft) => void draft.payouts.unshift(paper));
  // Added is not confirmed.
  expect(forecast(state())).toEqual(usual);
  expect(papers.payoutOutcome(store.getApp(), paper.id, paper.fields)).toMatchObject({
    kind: "change",
    date: "2026-12-28",
    from: 5_200,
    to: 3_700,
  });

  papers.confirmPayout(paper.id, paper.fields, words);
  expect(checkDay(state(), "2027-01-10")).toMatchObject({ left: 0 });
  expect(checkDay(state(), "2027-01-11")).toMatchObject({ left: -420 });
  expect(forecast(state())).toEqual(forecast(deliverySampleState(SAMPLE_TODAY, SLOW_WEEK_PAYOUT)));

  store.undo();
  expect(forecast(state())).toEqual(usual);
});
