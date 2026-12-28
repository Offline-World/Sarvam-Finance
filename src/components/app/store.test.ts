import { beforeEach, describe, expect, it, vi } from "vitest";
import { SHOWN_ROLES, type ShownRole } from "@/lib/money/roles";
import { SAMPLE_TODAY } from "@/lib/money/sample";
import { sampleStateForRole } from "@/lib/money/samples";

const ME = "sarvam-finance";
const SHOP = "sarvam-finance:business";
const RIDER = "sarvam-finance:delivery";
const ROLE = "sarvam-finance-role";

let saved: Map<string, string>;
beforeEach(() => {
  saved = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

/** A new copy of the store over the same storage: a reload, or a second tab. */
const openTab = () => {
  vi.resetModules();
  return import("./store");
};
const balance = (key: string) => JSON.parse(saved.get(key)!).core.balance as number;
type Store = Awaited<ReturnType<typeof openTab>>;
const setBalance = (tab: Store, amount: number) =>
  tab.update((draft) => {
    draft.core.balance = amount;
  }, "Saved");

/** What the app wrote before roles existed. */
async function savedBeforeRoles() {
  const { role, ...rest } = (await openTab()).sampleApp("me", "te");
  expect(role).toBe("me");
  return JSON.stringify({ ...rest, mode: "own", edited: true, core: { ...rest.core, balance: 77_777 } });
}

describe("each role's own numbers", () => {
  it("says which roles hold the person's own numbers, open or not", async () => {
    const tab = await openTab();
    expect(SHOWN_ROLES.map(tab.hasOwnNumbers)).toEqual([false, false, false]);
    tab.switchRole("delivery");
    tab.update((draft) => {
      draft.mode = "own";
    }, "Saved");
    tab.switchRole("me");
    expect(SHOWN_ROLES.map(tab.hasOwnNumbers)).toEqual([false, true, false]);
    expect(SHOWN_ROLES.map((await openTab()).hasOwnNumbers)).toEqual([false, true, false]);
  });

  it("starts every role from its own sample", async () => {
    const tab = await openTab();
    expect(tab.getApp().role).toBe("me");
    for (const role of SHOWN_ROLES) {
      tab.switchRole(role);
      expect(tab.getApp()).toEqual(tab.sampleApp(role));
      expect(tab.getApp().core).toEqual(sampleStateForRole(role, SAMPLE_TODAY));
    }
  });

  it("saves under its own key, and brings each back after switching and reloading", async () => {
    const tab = await openTab();
    const amounts: [ShownRole, string, number][] = [["me", ME, 111], ["delivery", RIDER, 222], ["business", SHOP, 333]];
    for (const [role, , amount] of amounts) {
      tab.switchRole(role);
      setBalance(tab, amount);
    }
    expect(amounts.map(([, key]) => balance(key))).toEqual([111, 222, 333]);
    expect(saved.get(ROLE)).toBe("business");

    const reloaded = await openTab();
    expect(reloaded.getApp()).toMatchObject({ role: "business", core: { balance: 333 } });
    for (const [role, , amount] of amounts) {
      reloaded.switchRole(role);
      expect(reloaded.getApp()).toMatchObject({ role, core: { balance: amount } });
    }
  });

  it("keeps two tabs with different roles apart", async () => {
    const first = await openTab();
    setBalance(first, 111);
    const second = await openTab();
    second.switchRole("business");
    setBalance(second, 333);
    // The last role is now business, but this tab still shows Me.
    setBalance(first, 112);
    expect([balance(ME), balance(SHOP)]).toEqual([112, 333]);
  });

  it("can't undo one role's change in another", async () => {
    const tab = await openTab();
    setBalance(tab, 111);
    tab.switchRole("business");
    tab.undo();
    expect(tab.getApp()).toEqual(tab.sampleApp("business"));
    expect(balance(ME)).toBe(111);
    expect(saved.has(SHOP)).toBe(false);
  });

  it("puts late work into the role it began in", async () => {
    const tab = await openTab();
    setBalance(tab, 111);
    tab.switchRole("business");
    tab.updateIn("me", (draft) => {
      draft.ideas.push({ id: "late", name: "Late", itemId: "gym", perMonth: 1 });
    });
    expect(tab.getApp().ideas).toEqual([]);
    expect(saved.has(SHOP)).toBe(false);
    tab.switchRole("me");
    expect(tab.getApp()).toMatchObject({ ideas: [{ id: "late" }], core: { balance: 111 } });
  });

  it("keeps the language when switching, also after a reload", async () => {
    const tab = await openTab();
    tab.update((draft) => {
      draft.language = "hi";
    });
    tab.switchRole("business");
    expect((await openTab()).getApp()).toMatchObject({ role: "business", language: "hi" });
  });

  it("starts again with the open role's sample when only a language is given", async () => {
    const tab = await openTab();
    tab.switchRole("business");
    setBalance(tab, 333);
    tab.replaceApp(tab.sampleApp("te"));
    expect(JSON.parse(saved.get(SHOP)!)).toEqual(JSON.parse(JSON.stringify(tab.sampleApp("business", "te"))));
    expect(saved.has(ME)).toBe(false);
  });
});

describe("numbers saved before roles existed", () => {
  it("open as Me, with nothing lost and nothing written", async () => {
    const before = await savedBeforeRoles();
    saved.set(ME, before);
    const tab = await openTab();
    expect(tab.getApp()).toEqual({ ...JSON.parse(before), role: "me" });
    expect(tab.getStorageTrouble()).toBeNull();
    expect([...saved]).toEqual([[ME, before]]);
    tab.switchRole("delivery");
    expect(saved.get(ME)).toBe(before);
  });
});

describe("saved values that can't be used", () => {
  it.each(["family", "shop", ""])("opens Me for the role %j, and says so until the person chooses", async (role) => {
    saved.set(ROLE, role);
    const tab = await openTab();
    expect(tab.getApp().role).toBe("me");
    setBalance(tab, 111);
    expect(tab.getStorageTrouble()).toBe("role");
    expect(saved.get(ROLE)).toBe(role);
    tab.switchRole("me");
    expect(tab.getStorageTrouble()).toBeNull();
    expect(saved.get(ROLE)).toBe("me");
  });

  it.each([
    ["cut off", (text: string) => text.slice(0, 40)],
    ["empty", () => "null"],
    ["without an amount", (text: string) => text.replace(/"balance":\d+/, '"balance":null')],
    ["another role's", (text: string) => text.replace('"role":"business"', '"role":"delivery"')],
    ["with a broken list", (text: string) => text.replace('"papers":[]', '"papers":{}')],
  ])("leaves numbers that are %s alone, and keeps a copy before starting again", async (_, spoil) => {
    const good = JSON.stringify((await openTab()).sampleApp("business"));
    const bad = spoil(good);
    expect(bad).not.toBe(good);
    saved.set(SHOP, bad);
    saved.set(ROLE, "business");

    const tab = await openTab();
    expect(tab.getApp()).toEqual(tab.sampleApp("business"));
    expect(tab.getStorageTrouble()).toBe("numbers");
    setBalance(tab, 333);
    tab.undo();
    expect(saved.get(SHOP)).toBe(bad);

    // The other roles still save.
    tab.switchRole("me");
    expect(tab.getStorageTrouble()).toBeNull();
    setBalance(tab, 111);
    expect(balance(ME)).toBe(111);
    tab.updateIn("business", (draft) => {
      draft.core.balance = 1;
    });
    expect(saved.get(SHOP)).toBe(bad);

    tab.switchRole("business");
    tab.replaceApp(tab.sampleApp("business"));
    expect(tab.getStorageTrouble()).toBeNull();
    expect(balance(SHOP)).toBe(1_35_000);
    const copies = [...saved].filter(([key]) => key.startsWith("sarvam-finance-unreadable:business:"));
    expect(copies.map(([, text]) => text)).toEqual([bad]);
  });

  it("doesn't start again when the copy can't be kept", async () => {
    saved.set(ME, "{");
    const tab = await openTab();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: () => {
        throw new Error("full");
      },
    });
    tab.replaceApp(tab.sampleApp("me"));
    expect(tab.getStorageTrouble()).toBe("numbers");
    expect([...saved]).toEqual([[ME, "{"]]);
  });
});
