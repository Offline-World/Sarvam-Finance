import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { formatDate, translate } from "@/i18n";
import type { Language } from "@/i18n/languages";
import type { AppView } from "../app/use-app";

beforeEach(() => {
  const saved = new Map([["sarvam-finance-role", "delivery"]]);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
  });
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
});

/** The review screen as it first appears, without a browser. */
async function screen(language: Language, confirmed = false) {
  vi.resetModules();
  const store = await import("../app/store");
  const papers = await import("./payout-papers");
  const { PayoutReview } = await import("./payout-review");
  const { moneyState } = await import("../app/plan");
  const view = (): AppView => {
    const app = store.getApp();
    return {
      app,
      state: moneyState(app),
      savedState: moneyState(app),
      language,
      t: (key, values) => translate(language, key, values),
      date: (date) => formatDate(date!, language),
      longDate: (date) => formatDate(date, language, { day: "numeric", month: "long" }),
    };
  };
  const paper = papers.samplePayoutPaper();
  store.update((draft) => void draft.payouts.unshift(paper));
  if (confirmed) papers.confirmPayout(paper.id, paper.fields, view());
  const shown = view();
  return renderToStaticMarkup(
    <PayoutReview view={shown} paper={shown.app.payouts[0]} onFile={() => {}} onClose={() => {}} />,
  );
}

it("shows the sample page and the change before Confirm", async () => {
  const page = await screen("en");
  expect(page).toContain("Sample: 22 December to 28 December");
  expect(page).toContain("28 December: ₹5,200 becomes ₹3,700");
  expect(page).toContain("A made-up paper.");
  expect(page).toContain("Confirm these");
});

it("shows what the plan counts once confirmed, with a way back", async () => {
  const page = await screen("en", true);
  expect(page).toContain("Your plan counts ₹3,700 on 28 December.");
  expect(page).toContain("Change it");
  expect(page).not.toContain("Confirm these");
  expect(page).not.toContain("becomes");
});

it.each(["hi", "te"] as const)("has every word in %s", async (language) => {
  const page = await screen(language);
  expect(page).toContain(translate(language, "payoutNet"));
  expect(page).not.toMatch(/Net payout|becomes|\?\?/);
});
