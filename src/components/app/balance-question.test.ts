import { beforeEach, describe, expect, it, vi } from "vitest";
import { readMoneyState } from "@/agent/state";
import { runTool } from "@/agent/tools";
import { forecast } from "@/lib/money/forecast";
import { purchaseCards } from "../ask/options";
import { moneyState } from "./plan";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));

let saved: Map<string, string>;
beforeEach(() => {
  saved = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
  });
});

/** Own numbers with ₹500 of usual spending a day, and a balance typed in on `today`. */
async function openOwn(today: string, role: "me" | "business" = "me") {
  vi.resetModules();
  const store = await import("./store");
  store.switchRole(role);
  const sample = store.sampleApp(role);
  store.replaceApp({
    ...sample, mode: "own", edited: true, entries: [],
    core: {
      ...sample.core, today, balance: 40_000,
      habits: [{ id: "other", name: "Usual", perDay: 500, flexibility: "fixed" }],
    },
  });
  return store;
}
type Store = Awaited<ReturnType<typeof openOwn>>;
const asks = (store: Store) => store.balanceIsOld(store.getApp(), store.todayInIndia());
const tomorrow = (store: Store) => forecast(moneyState(store.getApp()), { through: "2026-12-27" }).at(-1)!.balance;

describe("a balance from an earlier day", () => {
  it("asks once, and then counts a usual expense once and dates everything today", async () => {
    const store = await openOwn("2026-12-01");
    expect(asks(store)).toBe(true);
    store.update((draft) => store.setBalance(draft, 30_000), "Saved");
    expect(asks(store)).toBe(false);
    expect(store.getApp().core).toMatchObject({ balance: 30_000, today: "2026-12-26" });

    // Today's usual ₹500 is logged, and tomorrow's is still to come.
    expect(store.changesBalance(store.getApp(), "2026-12-26")).toBe(true);
    store.update((draft) => {
      draft.core.balance -= 500;
    });
    expect(tomorrow(store)).toBe(29_000);

    const state = readMoneyState(moneyState(store.getApp()));
    expect(await runTool(state, "draft_expense", { amount: 500, date: "2026-12-26", category: "Lunch" })).toMatchObject({ status: "ok" });
    const first = purchaseCards(state, { price: 5_000 }).map(({ payments }) => payments[0].date).sort()[0];
    expect(first).toBe("2026-12-26");
  });

  it("is used as it was saved, with the days ahead counted from today", async () => {
    const store = await openOwn("2026-12-01");
    expect(moneyState(store.getApp())).toMatchObject({ balance: 40_000, today: "2026-12-26" });
    // Tomorrow costs a usual ₹500, and the weeks since the 1st cost nothing more.
    expect(tomorrow(store)).toBe(39_500);
    // The page can still say how old it is.
    expect(store.getApp().core.today).toBe("2026-12-01");
    store.replaceApp(store.sampleApp("me"));
    expect(moneyState(store.getApp()).today).toBe(store.getApp().core.today);
  });

  it("can be undone, and then asks again", async () => {
    const store = await openOwn("2026-12-01");
    store.update((draft) => store.setBalance(draft, -200), "Saved");
    expect(store.getApp().core.balance).toBe(-200);
    store.undo();
    expect(store.getApp().core).toMatchObject({ balance: 40_000, today: "2026-12-01" });
    expect(asks(store)).toBe(true);
  });

  it("isn't asked for today's numbers or the sample", async () => {
    const store = await openOwn("2026-12-26");
    expect(asks(store)).toBe(false);
    vi.setSystemTime(new Date("2027-01-20T06:00:00Z"));
    expect(asks(store)).toBe(true);
    store.replaceApp(store.sampleApp("me"));
    expect(asks(store)).toBe(false);
  });

  it("is judged for each role by its own numbers", async () => {
    const store = await openOwn("2026-12-01", "business");
    expect(asks(store)).toBe(true);
    store.switchRole("me");
    expect(asks(store)).toBe(false);
    store.switchRole("business");
    expect(asks(store)).toBe(true);
  });

  it("is noticed when India's midnight passes while the page is open", async () => {
    const store = await openOwn("2026-12-26");
    const page = new EventTarget();
    const frame = new EventTarget();
    vi.stubGlobal("document", page);
    vi.stubGlobal("window", frame);
    const { watchDay } = await import("./balance-question");
    const seen: boolean[] = [];
    const stop = watchDay(() => seen.push(asks(store)));
    vi.setSystemTime(new Date("2026-12-26T18:29:00Z"));
    frame.dispatchEvent(new Event("focus"));
    vi.setSystemTime(new Date("2026-12-26T18:31:00Z"));
    page.dispatchEvent(new Event("visibilitychange"));
    stop();
    frame.dispatchEvent(new Event("focus"));
    expect(seen).toEqual([false, true]);
  });
});
