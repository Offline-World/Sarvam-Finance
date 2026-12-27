import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PayoutStatementReading } from "@/documents/kinds/reading-types";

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
    again.papers.confirmPayout(paper.id, paper.fields);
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
