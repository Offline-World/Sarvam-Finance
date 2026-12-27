import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PayoutStatementReading } from "@/documents/kinds/reading-types";
import { formatDate, translate } from "@/i18n";

import type { PayoutPaper } from "./payout-papers";

vi.mock("server-only", () => ({}));

let saved: Map<string, string>;
beforeEach(() => {
  saved = new Map([["sarvam-finance-role", "delivery"]]);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
  });
});

const statement: PayoutStatementReading = {
  kind: "payout_statement",
  platform: "Sample Rides",
  weekStart: "2026-12-22",
  weekEnd: "2026-12-28",
  grossEarnings: 3_600,
  incentives: 450,
  deductions: 350,
  netPayout: 3_700,
  payoutDate: "2026-12-28",
  unsure: ["netPayout"],
};

const words: Parameters<typeof import("./payout-papers").confirmPayout>[2] = {
  t: (key, values) => translate("en", key, values),
  longDate: (date) => formatDate(date, "en", { day: "numeric", month: "long" }),
};

/** The app after a reload, with everything the tests need from the same copy of it. */
async function open() {
  vi.resetModules();
  const store = await import("../app/store");
  const papers = await import("./payout-papers");
  return { store, papers };
}

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
};
const week = { weekStart: "2026-12-22", weekEnd: "2026-12-28", netPayout: "3,700" };

describe("a payout statement to check", () => {
  it("holds only what was on the paper, and nothing of the file", async () => {
    const { papers } = await open();
    const paper = papers.payoutPaper({ ...statement, incentives: null, platform: null });
    expect(paper).toMatchObject({ kind: "payout", status: "needs_review", read: true, unsure: ["netPayout"] });
    expect(paper.fields).toEqual({
      weekStart: "2026-12-22",
      weekEnd: "2026-12-28",
      grossEarnings: "3600",
      deductions: "350",
      netPayout: "3700",
      payoutDate: "2026-12-28",
    });
    expect(paper).not.toHaveProperty("title");
    expect(papers.payoutPaper()).toMatchObject({ fields: {}, read: false });
  });

  it("is kept apart from payslips and survives a reload", async () => {
    const { store, papers } = await open();
    const paper = papers.payoutPaper(statement);
    store.update((draft) => void draft.payouts.unshift(paper));
    const again = await open();
    expect(again.store.getApp().payouts).toEqual([JSON.parse(JSON.stringify(paper))]);
    expect(again.store.getApp().papers).toEqual([]);
    const { confirmedPayslips } = await import("../app/payslip");
    again.papers.confirmPayout(paper.id, paper.fields, words);
    expect(confirmedPayslips(again.store.getApp())).toEqual([]);
    expect(again.store.getStorageTrouble()).toBeNull();
  });
});

describe("the boxes", () => {
  it("are read with rupee signs and commas", async () => {
    const { papers } = await open();
    expect(papers.readPayoutForm(form({ ...week, grossEarnings: "₹3,600", platform: " Sample Rides ", incentives: "" }))).toEqual({
      fields: { ...week, netPayout: "3700", grossEarnings: "3600", platform: "Sample Rides" },
    });
  });

  it.each([
    [{ ...week, netPayout: "a lot" }, "payoutErrNumbers"],
    [{ ...week, deductions: "-1" }, "payoutErrNumbers"],
    [{ ...week, platform: "Sample Rides 9876543210" }, "payoutErrPlatform"],
    [{ weekStart: "2026-12-22", netPayout: "3700" }, "payoutErrNeeds"],
    [{ weekStart: "2026-12-22", weekEnd: "2026-12-28" }, "payoutErrNeeds"],
    [{ ...week, weekEnd: "2026-12-29" }, "payoutErrWeek"],
    [{ ...week, weekEnd: "2026-12-21" }, "payoutErrWeek"],
    [{ ...week, payoutDate: "2026-12-21" }, "payoutErrPaidOn"],
  ])("refuses %o", async (values, error) => {
    const { papers } = await open();
    expect(papers.readPayoutForm(form(values))).toBe(error);
  });
});

describe("confirming a statement", () => {
  /** A rider with one statement waiting to be checked. */
  async function rider(change: Partial<PayoutStatementReading> = {}) {
    const tab = await open();
    const add = (more: Partial<PayoutStatementReading> = change) => {
      const paper = tab.papers.payoutPaper({ ...statement, ...more });
      tab.store.update((draft) => void draft.payouts.unshift(paper));
      return paper;
    };
    const paper = add();
    const app = () => tab.store.getApp();
    return {
      ...tab,
      add,
      paper,
      app,
      amounts: () => app().core.dated!.slice(0, 3).map(({ amount }) => amount),
      saved: (id = paper.id) => app().payouts.find((item) => item.id === id),
      confirm: (more: PayoutPaper["fields"] = {}, id = paper.id) =>
        tab.papers.confirmPayout(id, { ...app().payouts.find((item) => item.id === id)!.fields, ...more }, words),
      result: (id = paper.id) => tab.papers.payoutResult(app(), app().payouts.find((item) => item.id === id)!, words),
      outcome: (id = paper.id) => tab.papers.payoutOutcome(app(), id, app().payouts.find((item) => item.id === id)!.fields),
    };
  }

  it("shows the change first, and changes nothing until then", async () => {
    const tab = await rider();
    expect(tab.outcome()).toEqual({ kind: "change", paymentId: "week-1", date: "2026-12-28", from: 5_200, to: 3_700 });
    expect(tab.amounts()).toEqual([5_200, 5_200, 5_200]);
  });

  it("changes only the matching payout, keeps it after a reload, and can be undone", async () => {
    const tab = await rider();
    tab.confirm();
    expect(tab.amounts()).toEqual([3_700, 5_200, 5_200]);
    expect(tab.result()).toBe("Your plan counts ₹3,700 on 28 December.");
    expect((await open()).store.getApp().core.dated![0].amount).toBe(3_700);

    tab.store.undo();
    expect(tab.amounts()).toEqual([5_200, 5_200, 5_200]);
    expect(tab.saved()).toMatchObject({ status: "needs_review" });
  });

  it("uses the corrected value, not what was read", async () => {
    const tab = await rider();
    tab.confirm({ netPayout: "4100" });
    expect(tab.amounts()).toEqual([4_100, 5_200, 5_200]);
  });

  it("puts the payout back while it is changed or once it is deleted", async () => {
    const tab = await rider();
    tab.confirm();
    tab.papers.changePayout(tab.paper.id, words);
    expect(tab.amounts()).toEqual([5_200, 5_200, 5_200]);
    expect(tab.saved()).not.toHaveProperty("applied");
    tab.confirm({ netPayout: "3000" });
    expect(tab.amounts()).toEqual([3_000, 5_200, 5_200]);
    tab.papers.deletePayout(tab.paper.id, words);
    expect(tab.amounts()).toEqual([5_200, 5_200, 5_200]);
    expect(tab.saved()).toBeUndefined();
    tab.store.undo();
    expect(tab.amounts()).toEqual([3_000, 5_200, 5_200]);
  });

  it("leaves an amount that was changed afterwards", async () => {
    const tab = await rider();
    tab.confirm();
    tab.store.update((draft) => {
      draft.core.dated![0].amount = 4_000;
    });
    expect(tab.result()).toBe(words.t("payoutNotUsed"));
    tab.papers.deletePayout(tab.paper.id, words);
    expect(tab.amounts()[0]).toBe(4_000);
  });

  it.each([
    ["a week that is over, with no payout date", { weekStart: "2026-12-14", weekEnd: "2026-12-20", payoutDate: null }, "over", "payoutWeekOver"],
    ["money already paid", { payoutDate: "2026-12-26" }, "over", "payoutWeekOver"],
    ["a week with no payout", { weekStart: "2026-12-29", weekEnd: "2027-01-02", payoutDate: null }, "none", "payoutNoMatch"],
  ] as const)("keeps the paper and leaves the plan alone for %s", async (_, change, kind, message) => {
    const tab = await rider(change);
    expect(tab.outcome().kind).toBe(kind);
    tab.confirm();
    expect(tab.amounts()).toEqual([5_200, 5_200, 5_200]);
    expect(tab.saved()).toMatchObject({ status: "ready" });
    expect(tab.result()).toBe(`${words.t(message)} ${words.t("payoutPaperKept")}`);
  });

  it("never takes the same week twice", async () => {
    const tab = await rider();
    tab.confirm();
    for (const again of [{}, { weekStart: "2026-12-21", weekEnd: "2026-12-27", netPayout: 3_000 }]) {
      const second = tab.add(again);
      expect(tab.outcome(second.id)).toEqual({ kind: "taken" });
      expect(() => tab.confirm({}, second.id)).toThrow("taken");
      expect(tab.saved(second.id)).toMatchObject({ status: "needs_review" });
    }
    expect(tab.amounts()).toEqual([3_700, 5_200, 5_200]);
  });

  it("never lets a second statement take the payout the first one set", async () => {
    // Two parts of one week, paid on the same day.
    const tab = await rider({ weekEnd: "2026-12-26" });
    tab.confirm();
    const rest = tab.add({ weekStart: "2026-12-27" });
    expect(tab.outcome(rest.id)).toEqual({ kind: "taken" });
    // The week after has a payout of its own.
    const later = tab.add({ weekStart: "2026-12-29", weekEnd: "2027-01-04", payoutDate: "2027-01-04", netPayout: 4_000 });
    tab.confirm({}, later.id);
    expect(tab.amounts()).toEqual([3_700, 4_000, 5_200]);
  });

  it("keeps someone's own statement when they start with their own numbers, without claiming a change", async () => {
    const tab = await rider();
    tab.confirm();
    const { ownApp } = await import("../app/own-numbers");
    const { dated, ...core } = tab.app().core;
    expect(dated).toBeDefined();
    tab.store.replaceApp(ownApp(tab.app(), core));
    expect(tab.saved()).not.toHaveProperty("applied.paymentId");
    expect(tab.result()).toBe(`${words.t("payoutNoMatch")} ${words.t("payoutPaperKept")}`);
  });
});
