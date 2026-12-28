import { beforeEach, expect, it, vi } from "vitest";
import { BUSINESS_ADVANCE_DATE, BUSINESS_ORDER_DATE, BUSINESS_PAYROLL_DATE } from "@/lib/money/samples";
import { checkDay, mostToPay, withDated } from "@/lib/money/dispatch";
import { paymentPlans } from "@/lib/money/week-plans";
import { forecast } from "@/lib/money/forecast";
import { moneyState } from "../app/plan";
import { checkUntil } from "./check";
import { payLink } from "./chosen-way";
import { dispatchRows, reminderFor, usualPayday } from "./rows";

const SHOP = "sarvam-finance:business";
let saved: Map<string, string>;
beforeEach(() => {
  saved = new Map([["sarvam-finance-role", "business"]]);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
  });
});
const open = () => {
  vi.resetModules();
  return import("../app/store");
};
type Store = Awaited<ReturnType<typeof open>>;
const board = (store: Store, state = moneyState(store.getApp())) =>
  dispatchRows(state, store.getApp().orders, BUSINESS_PAYROLL_DATE).map(({ id, date, amount, status }) => [id, date, amount, status]);

it("shows payroll too low and order 204 held by its delivery proof", async () => {
  const store = await open();
  expect(usualPayday(moneyState(store.getApp()))).toBe(BUSINESS_PAYROLL_DATE);
  expect(board(store)).toEqual([
    ["bank", "2026-12-26", 1_35_000, "today"],
    ["advance", "2027-01-07", -40_000, "onTime"],
    ["payroll", "2027-01-08", -85_000, "tooLow"],
    ["order-204", "2027-01-11", 1_20_000, "held"],
    ["order-204-delivery_proof", undefined, undefined, "missing"],
  ]);
});

it("answers the plan's four questions without changing the saved numbers", async () => {
  const store = await open();
  const before = structuredClone(store.getApp());
  const state = moneyState(store.getApp());
  expect(checkDay(state, BUSINESS_PAYROLL_DATE)).toMatchObject({ left: 10_000, short: 15_000 });

  const monday = withDated(state, "order-204", { held: false, date: BUSINESS_ORDER_DATE });
  expect(checkDay(monday, BUSINESS_PAYROLL_DATE)).toMatchObject({ left: 10_000, short: 15_000 });
  expect(forecast(monday, { through: BUSINESS_ORDER_DATE }).at(-1)!.balance).toBe(1_30_000);

  const thursday = withDated(state, "order-204", { held: false, date: BUSINESS_ADVANCE_DATE });
  expect(checkDay(thursday, BUSINESS_PAYROLL_DATE)).toMatchObject({ left: 1_30_000, short: 0 });
  expect(board(store, thursday)).toContainEqual(["payroll", "2027-01-08", -85_000, "clears"]);

  expect(mostToPay(state, "advance", BUSINESS_PAYROLL_DATE)).toBe(25_000);
  const less = withDated(state, "advance", { amount: 25_000 });
  expect(board(store, less)).toContainEqual(["payroll", "2027-01-08", -85_000, "clears"]);
  expect(store.getApp()).toEqual(before);
  expect(saved.has(SHOP)).toBe(false);
});

it("releases order 204 when the delivery proof arrives, saves it, and can undo it", async () => {
  const store = await open();
  store.markPaper("204", "delivery_proof", "have", "Saved");
  const rows = board(store);
  expect(rows).toContainEqual(["order-204", "2027-01-11", 1_20_000, "onTime"]);
  // Monday's money can't pay Friday's wages.
  expect(rows).toContainEqual(["payroll", "2027-01-08", -85_000, "tooLow"]);
  expect(rows).toHaveLength(4);

  const reloaded = await open();
  expect(board(reloaded)).toEqual(rows);
  reloaded.markPaper("204", "invoice", "missing", "Saved");
  expect(board(reloaded)).toContainEqual(["order-204-invoice", undefined, undefined, "missing"]);
  reloaded.undo();
  expect(board(reloaded)).toEqual(rows);

  store.undo();
  expect(board(store)).toContainEqual(["order-204", "2027-01-11", 1_20_000, "held"]);
  expect(JSON.parse(saved.get(SHOP)!).core.dated[2].held).toBe(true);
});

it("opens business numbers saved before orders existed, and refuses a broken order", async () => {
  const { orders, ...old } = (await open()).sampleApp("business");
  saved.set(SHOP, JSON.stringify({ ...old, edited: true, core: { ...old.core, balance: 1_40_000 } }));
  const store = await open();
  expect(store.getStorageTrouble()).toBeNull();
  expect(store.getApp()).toMatchObject({ core: { balance: 1_40_000 }, orders });

  vi.spyOn(console, "error").mockImplementation(() => {});
  saved.set(SHOP, JSON.stringify({ ...old, orders: [{ id: "204" }] }));
  expect((await open()).getStorageTrouble()).toBe("numbers");
});

it("keeps orders out of the other roles, and shows monthly bills too", async () => {
  const store = await open();
  expect([store.sampleApp("me").orders, store.sampleApp("delivery").orders]).toEqual([[], []]);
  const state = moneyState(store.getApp());
  const rent = { id: "rent", name: "Rent", direction: "out", amount: 5_000, day: 5, flexibility: "fixed" } as const;
  expect(board(store, { ...state, recurring: [rent] })[1]).toEqual(["rent-2027-01-05", "2027-01-05", -5_000, "onTime"]);
});

it("forgets the paper it was read from when that paper is marked missing", async () => {
  const store = await open();
  store.update((draft) => {
    Object.assign(draft.orders[0].papers[2], { status: "have", paperId: "p1" });
  });
  store.markPaper("204", "delivery_proof", "missing", "Saved");
  expect(store.getApp().orders[0].papers[2]).toEqual({ kind: "delivery_proof", status: "missing", owner: "Delivery partner" });
});

it("holds a payment until every order it covers has its papers", async () => {
  const store = await open();
  store.update((draft) => {
    draft.orders.push({ ...structuredClone(draft.orders[0]), id: "205" });
  });
  const held = () => store.getApp().core.dated?.find(({ id }) => id === "order-204")?.held;
  store.markPaper("204", "delivery_proof", "have", "Saved");
  expect(held()).toBe(true);
  store.markPaper("205", "delivery_proof", "have", "Saved");
  expect(held()).toBe(false);
});

it("opens business numbers saved by the first version of this page", async () => {
  const { core, ...rest } = (await open()).sampleApp("business");
  const dated = core.dated!.map((item) => (item.id === "order-204" ? { ...item, held: false } : item));
  // Written out, so a later change to the format can't pass by changing both sides.
  const orders = [{
    id: "204", paymentId: "order-204", buyer: "Sample Stores", buyerLanguage: "te",
    papers: [
      { kind: "purchase_order", status: "have", owner: "Sample Stores" },
      { kind: "invoice", status: "have", owner: "The shop" },
      { kind: "delivery_proof", status: "have", owner: "Delivery partner" },
    ],
  }];
  saved.set(SHOP, JSON.stringify({ ...rest, edited: true, core: { ...core, dated }, orders }));
  const store = await open();
  expect(store.getStorageTrouble()).toBeNull();
  expect(store.getApp()).toMatchObject({ edited: true, orders });
  expect(board(store)).toContainEqual(["order-204", "2027-01-11", 1_20_000, "onTime"]);
});

it("never lets later income hide a day that can't be paid", async () => {
  const state = moneyState((await open()).getApp());
  const monday = withDated(state, "order-204", { held: false, date: BUSINESS_ORDER_DATE });
  // The day after the buyer pays looks fine alone.
  expect(checkDay(monday, "2027-01-12")).toMatchObject({ short: 0 });
  expect(checkUntil(monday, "2027-01-12")).toEqual({ date: BUSINESS_PAYROLL_DATE, left: 10_000, short: 15_000 });
  expect(mostToPay(monday, "advance", "2027-01-12")).toBe(25_000);
  expect(checkUntil(withDated(monday, "advance", { amount: 25_000 }), "2027-01-12")).toEqual({ date: "2027-01-12", left: 1_45_000, short: 0 });

  // Wages due that day don't "clear" either, although Monday's money covers them.
  const wages = { id: "wages", name: "Wages", direction: "out" as const, amount: 5_000, date: "2027-01-12" };
  const later = dispatchRows({ ...monday, dated: [...monday.dated!, wages] }, [], "2027-01-12");
  expect(later.slice(2).map(({ id, status }) => [id, status])).toEqual([["payroll", "tooLow"], ["order-204", "onTime"], ["wages", "onTime"]]);

  const thursday = withDated(state, "order-204", { held: false, date: BUSINESS_ADVANCE_DATE });
  expect(checkUntil(thursday, "2027-01-12")).toMatchObject({ date: "2027-01-12", short: 0 });
  expect(mostToPay(thursday, "advance", "2027-01-12")).toBe(40_000);

  // The gap is before the supplier is paid, so paying less can't close it.
  const early = { ...state, dated: [...state.dated!, { id: "rent", name: "Rent", direction: "out" as const, amount: 1_20_000, date: "2027-01-02" }] };
  expect(checkUntil(withDated(early, "advance", { amount: 0 }), BUSINESS_PAYROLL_DATE)).toMatchObject({ date: "2027-01-02", short: 10_000 });
});

it("offers a reminder for money an order still waits for, in the buyer's language", async () => {
  const store = await open();
  const state = moneyState(store.getApp());
  const [order] = store.getApp().orders;
  expect(reminderFor(order, state)).toEqual({ amount: 1_20_000, dueDate: BUSINESS_ORDER_DATE, language: "te" });
  // It follows the order's own payment, whatever its amount, date and buyer are now.
  const moved = withDated(state, "order-204", { held: false, amount: 90_000, date: BUSINESS_ADVANCE_DATE });
  expect(reminderFor({ ...order, buyerLanguage: "hi" }, moved)).toEqual({ amount: 90_000, dueDate: BUSINESS_ADVANCE_DATE, language: "hi" });
});

it("offers no reminder once the buyer has paid, or when there is no money to ask for", async () => {
  const store = await open();
  const state = moneyState(store.getApp());
  const [order] = store.getApp().orders;
  expect(reminderFor(order, withDated(state, "order-204", { date: state.today }))).toBeNull();
  expect(reminderFor(order, withDated(state, "order-204", { date: "2026-12-01" }))).toBeNull();
  expect(reminderFor(order, withDated(state, "order-204", { amount: 0 }))).toBeNull();
  expect(reminderFor({ ...order, paymentId: "gone" }, state)).toBeNull();
  expect(reminderFor({ ...order, paymentId: "payroll" }, state)).toBeNull();
  expect(reminderFor(order, { ...state, dated: undefined })).toBeNull();
});

it("shows the rest of a payment in two parts, and that it needs the held order", async () => {
  const state = moneyState((await open()).sampleApp("business"));
  const { orders } = (await open()).sampleApp("business");
  const parts = paymentPlans(state)!.plans.find(({ id }) => id === "parts")!;
  const rows = dispatchRows(parts.state, orders, BUSINESS_PAYROLL_DATE, 7).map(({ id, amount, status }) => [id, amount, status]);
  expect(rows).toContainEqual(["payroll", -85_000, "clears"]);
  expect(rows.at(-1)).toEqual(["advance-rest", -15_000, "tooLow"]);
});

it("links to Pay everyone with the way that was picked, and to the plain page for today's plan", () => {
  expect(payLink("parts")).toBe("/dispatch?way=parts");
  expect(payLink("now")).toBe("/dispatch");
});
