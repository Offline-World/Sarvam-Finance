import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { languages, translate } from "@/i18n";
import { en } from "@/i18n/en";
import { hi } from "@/i18n/hi";
import { te } from "@/i18n/te";
import { dispatchCheck } from "@/lib/money/dispatch-check";
import { SHOWN_ROLES } from "@/lib/money/roles";
import { sampleCategories } from "@/lib/money/sample";
import { sampleOrders } from "@/lib/money/orders";
import { sampleStateForRole } from "@/lib/money/samples";
import { tickedOnly } from "../pages/cupboard";
import { sampleName, shownApp, withSampleNames } from "./sample-names";
import { sampleApp } from "./store";
import { readNumber } from "./ui";

/** Found by a tester on a phone, 27 December 2026. */

const saved = new Map<string, string>();
beforeEach(() => {
  saved.clear();
  vi.resetModules();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
    removeItem: (key: string) => void saved.delete(key),
  });
});
afterEach(() => vi.unstubAllGlobals());

it("offers only languages the whole site is written in", () => {
  const written: Record<string, object> = { en, hi, te };
  for (const { code } of languages) expect(Object.keys(en).filter((key) => !(key in (written[code] ?? {})))).toEqual([]);
});

it("opens in English for someone who had chosen a language that is no longer offered", async () => {
  const store = await import("./store");
  store.update((draft) => { draft.language = "ta"; });
  vi.resetModules();
  const again = await import("./store");
  expect(again.getStorageTrouble()).toBeNull();
  expect(again.getApp().language).toBe("en");
});

it.each(["hi", "te"] as const)("names everything in the samples in %s", (language) => {
  const names = SHOWN_ROLES.flatMap((role) => {
    const { recurring, habits, goals, dated = [] } = sampleStateForRole(role);
    return [...recurring, ...habits, ...goals, ...dated].map(({ name }) => name);
  });
  const owners = sampleOrders().flatMap(({ buyer, papers }) => papers.map(({ owner }) => owner).filter((owner) => owner !== buyer));
  for (const name of [...names, ...owners, ...sampleCategories.map((category) => category.name)])
    expect(sampleName(name, language), name).not.toMatch(/^[\x20-\x7e]+$/);
});

it("changes only what is shown, and never what someone typed in", () => {
  const app = { ...sampleApp("me"), language: "hi" as const };
  expect(shownApp(app).core.recurring[0].name).toBe("सैलरी");
  expect(app.core.recurring[0].name).toBe("Salary");
  expect(shownApp({ ...app, mode: "own" }).core.recurring[0].name).toBe("Salary");
  const plan = sampleStateForRole("me");
  const strip = (state: typeof plan) => JSON.stringify(state, (key, value) => (key === "name" ? undefined : value));
  expect(strip(withSampleNames(plan, "te"))).toBe(strip(plan));
});

it.each([
  ["40,000", 40_000], ["1,40,000", 1_40_000], ["140,000", 1_40_000], ["₹1,40,000.50", 1_40_000.5], ["-1,234", -1_234],
  ["-99999999", -9_99_99_999], ["40k", 40_000], ["1.5 lakh", 1_50_000],
])("reads %s", (text, amount) => expect(readNumber(text)).toBe(amount));

it.each(["1000,50", "-99999999,99", "1,40", "1,4000", ",500", "12,34,56", "99999999999999", "abc", ""])(
  "doesn't guess at %j", (text) => expect(readNumber(text)).toBeNaN());

it("tells a paper that was only ticked from an empty file", () => {
  const shop = sampleApp("business");
  expect(tickedOnly(shop, "invoice")).toEqual(["Order 204"]);
  expect(tickedOnly(shop, "delivery_proof")).toEqual([]);
  expect(tickedOnly(sampleApp("me"), "payslip")).toEqual([]);
});

it("says when a good answer needs held money to be released", () => {
  const ask = (changes: Parameters<typeof dispatchCheck>[1]["changes"]) => {
    const answer = dispatchCheck(sampleStateForRole("business"), { date: "2027-01-08", changes });
    if (answer.status !== "ok") throw new Error(answer.message);
    return answer.facts.onlyIfReleased;
  };
  expect(ask([{ id: "order-204", date: "2027-01-07", released: true }])).toEqual(["Order 204"]);
  expect(ask([{ id: "advance", amount: 25_000 }])).toEqual([]);
  expect(translate("en", "picOnlyIf", { n: "Order 204", p: "Delivery proof" })).toContain("Still missing: Delivery proof");
});
