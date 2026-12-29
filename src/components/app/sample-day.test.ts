import { beforeEach, expect, it, vi } from "vitest";

const saved = new Map<string, string>();
beforeEach(() => {
  saved.clear();
  vi.resetModules();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => void saved.set(key, value),
    removeItem: (key: string) => void saved.delete(key),
  });
});
const on = async (time: string) => {
  vi.setSystemTime(new Date(time));
  vi.resetModules();
  return { store: await import("./store"), payouts: await import("../pages/payout-papers"), papers: await import("../pages/business-papers") };
};

it("opens the samples on the real day in India", async () => {
  const { store } = await on("2026-12-29T07:00:00Z");
  expect(store.getApp().core).toMatchObject({ today: "2026-12-29", balance: 16_620 });
  expect(store.getApp().entries[0].date).toBe("2026-12-29");
  store.switchRole("delivery");
  expect(store.getApp().core.dated![0].date).toBe("2027-01-04");
});

it("moves an untouched sample to the next day and keeps the chat", async () => {
  const { store } = await on("2026-12-29T07:00:00Z");
  store.update((draft) => void draft.turns.push({ id: "t", question: "Where can I save?", mentions: [], state: draft.core, result: { tool: "savings" } }));
  const next = await on("2026-12-30T07:00:00Z");
  expect(next.store.getApp().core.today).toBe("2026-12-30");
  expect(next.store.getApp().turns.map(({ question }) => question)).toEqual(["Where can I save?"]);
});

it("gives sample papers dates that fit the plan", async () => {
  const { store, payouts, papers } = await on("2027-01-05T07:00:00Z");
  store.switchRole("delivery");
  const paper = payouts.samplePayoutPaper();
  expect(paper.fields).toMatchObject({ weekStart: "2027-01-05", weekEnd: "2027-01-11", payoutDate: "2027-01-11" });
  expect(payouts.payoutOutcome(store.getApp(), paper.id, paper.fields)).toMatchObject({ kind: "change", date: "2027-01-11", to: 3_700 });
  store.switchRole("business");
  const order = store.getApp().core.dated!.find(({ id }) => id === "order-204")!;
  expect(papers.sampleBusinessPaper("invoice", "Sample").fields.dueDate).toBe(order.date);
});
