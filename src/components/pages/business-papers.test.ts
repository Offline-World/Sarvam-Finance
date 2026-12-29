import { beforeEach, expect, it, vi } from "vitest";
import type { BusinessPaperReading, DeliveryProofReading } from "@/documents/kinds/reading-types";
import { sampleDeliveryProof, sampleInvoice } from "@/documents/kinds/samples";
import { translate } from "@/i18n";
import { BUSINESS_PAYROLL_DATE } from "@/lib/money/samples";
import type { AppView } from "../app/use-app";

vi.mock("server-only", () => ({}));

const ME = "sarvam-finance";
const SHOP = "sarvam-finance:business";
let saved: Map<string, string>;
beforeEach(() => {
  saved = new Map([["sarvam-finance-role", "business"]]);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
  });
});

const t: AppView["t"] = (key, values) => translate("en", key, values);

/** The app after a reload, with everything the tests need from the same copy of it. */
async function open() {
  vi.resetModules();
  const store = await import("../app/store");
  const papers = await import("./business-papers");
  const { dispatchRows } = await import("../dispatch/rows");
  const { moneyState } = await import("../app/plan");
  const add = (reading: BusinessPaperReading) => {
    const paper = papers.businessPaper(reading.kind, "paper.pdf", reading);
    store.update((draft) => void draft.businessPapers.unshift(paper));
    return paper;
  };
  const paper = (id: string) => store.getApp().businessPapers.find((item) => item.id === id);
  return {
    store,
    papers,
    add,
    paper,
    /** Add a delivery proof and confirm it as the person would. */
    prove(change: Partial<DeliveryProofReading> = {}) {
      const added = add({ ...sampleDeliveryProof(), ...change });
      papers.confirmBusinessPaper(added.id, { fields: added.fields, signed: change.signed ?? true }, t);
      return added.id;
    },
    slot: (kind = "delivery_proof") => store.getApp().orders[0].papers.find((item) => item.kind === kind)!,
    held: () => store.getApp().core.dated!.find(({ id }) => id === "order-204")!.held,
    onBoard: () =>
      dispatchRows(moneyState(store.getApp()), store.getApp().orders, BUSINESS_PAYROLL_DATE).find(({ id }) => id === "order-204")!.status,
    result: (id: string) => papers.resultOf(store.getApp(), paper(id)!, t),
  };
}
type Tab = Awaited<ReturnType<typeof open>>;

/** Order, payment and Dispatch must always agree. */
const expectHeld = (tab: Tab) => {
  expect(tab.slot().status).toBe("missing");
  expect(tab.held()).toBe(true);
  expect(tab.onBoard()).toBe("held");
};
const expectReleased = (tab: Tab, paperId: string) => {
  expect(tab.slot()).toMatchObject({ status: "have", paperId });
  expect(tab.held()).toBe(false);
  expect(tab.onBoard()).toBe("onTime");
};

it("releases order 204 with the sample delivery proof, on Dispatch and after a reload, and can undo it", async () => {
  const tab = await open();
  const sample = tab.papers.sampleBusinessPaper("delivery_proof", "Sample");
  tab.store.update((draft) => void draft.businessPapers.unshift(sample));
  // Added is not confirmed, and what the AI saw is not the person's answer.
  expectHeld(tab);
  expect(sample).toMatchObject({ sample: true, status: "needs_review", signedRead: true });
  expect(sample.signed).toBeUndefined();

  tab.papers.confirmBusinessPaper(sample.id, { fields: sample.fields, signed: true }, t);
  expectReleased(tab, sample.id);
  expect(tab.result(sample.id)).toBe("Matched order 204. All its papers are here, so your forecast now counts its payment. No money has moved.");
  expectReleased(await open(), sample.id);

  tab.store.undo();
  expectHeld(tab);
  expect(tab.paper(sample.id)?.status).toBe("needs_review");
  expectHeld(await open());
});

it("keeps an unsigned proof without releasing anything", async () => {
  const tab = await open();
  const id = tab.prove({ signed: false });
  expectHeld(tab);
  expect(tab.paper(id)).toMatchObject({ status: "ready", signed: false });
  expect(tab.result(id)).toBe(`${t("bizUnsigned")} Order 204 is still on hold.`);
});

it("never confirms a proof while nobody has said if it's signed", async () => {
  const tab = await open();
  const { id, fields } = tab.add({ ...sampleDeliveryProof(), signed: null });
  expect(() => tab.papers.confirmBusinessPaper(id, { fields }, t)).toThrow("signed");
  expectHeld(tab);
  expect(tab.paper(id)?.status).toBe("needs_review");
});

it("doesn't release order 204 for another order's proof, and says no order matched", async () => {
  const tab = await open();
  const id = tab.prove({ orderNumber: "205", invoiceNumber: "INV-205" });
  expectHeld(tab);
  expect(tab.paper(id)?.status).toBe("ready");
  expect(tab.result(id)).toBe(t("bizNoMatch"));
});

it("says which paper an order still waits for", async () => {
  const tab = await open();
  const { id, fields } = tab.add(sampleInvoice());
  tab.papers.confirmBusinessPaper(id, { fields }, t);
  expect(tab.slot("invoice").paperId).toBe(id);
  expectHeld(tab);
  expect(tab.result(id)).toBe("Matched order 204. Its payment stays on hold until this arrives: Delivery proof.");
});

it("holds the payment again when its proof is deleted, and undo brings all of it back", async () => {
  const tab = await open();
  const id = tab.prove();
  tab.papers.deleteBusinessPaper(id, t);
  expectHeld(tab);
  expect(tab.paper(id)).toBeUndefined();
  expect(tab.slot()).not.toHaveProperty("paperId");

  tab.store.undo();
  expectReleased(tab, id);
  expect(tab.paper(id)?.status).toBe("ready");
  expectReleased(await open(), id);
});

it("holds the payment while a confirmed proof is changed, and checks the new numbers", async () => {
  const tab = await open();
  const id = tab.prove();
  tab.papers.changeBusinessPaper(id, t);
  expectHeld(tab);
  tab.store.undo();
  expectReleased(tab, id);

  tab.papers.changeBusinessPaper(id, t);
  tab.papers.confirmBusinessPaper(id, { fields: { orderNumber: "999" }, signed: true }, t);
  expectHeld(tab);
  tab.papers.changeBusinessPaper(id, t);
  tab.papers.confirmBusinessPaper(id, { fields: { orderNumber: "PO-204" }, signed: true }, t);
  expectReleased(tab, id);
});

it("uses another confirmed proof of the same order when one is deleted, but never an unsigned one", async () => {
  const tab = await open();
  const first = tab.prove();
  tab.prove({ signed: false });
  const last = tab.prove();
  expectReleased(tab, last);
  tab.papers.deleteBusinessPaper(last, t);
  expectReleased(tab, first);
  tab.papers.deleteBusinessPaper(first, t);
  expectHeld(tab);
});

it("says so when Dispatch no longer uses a confirmed paper", async () => {
  const tab = await open();
  const id = tab.prove();
  tab.store.markPaper("204", "delivery_proof", "missing", "Saved");
  expect(tab.result(id)).toBe(t("bizNotUsed", { n: "204" }));
});

it("never matches an order that has no payment in these numbers", async () => {
  const tab = await open();
  tab.store.update((draft) => {
    draft.core.dated = undefined;
  });
  const id = tab.prove();
  expect(tab.result(id)).toBe(t("bizNoMatch"));
  expect(tab.slot().status).toBe("missing");
});

it("keeps someone's own business papers when they start with their own numbers, without claiming a release", async () => {
  const tab = await open();
  const { ownApp } = await import("../app/own-numbers");
  const id = tab.prove();
  const sample = tab.papers.sampleBusinessPaper("invoice", "Sample");
  tab.store.update((draft) => void draft.businessPapers.unshift(sample));
  expect(tab.result(id)).toContain("your forecast now counts its payment");

  // Own numbers have no dated payments, so the sample's order has nothing to release.
  const { dated, ...core } = tab.store.getApp().core;
  expect(dated).toBeDefined();
  tab.store.replaceApp(ownApp(tab.store.getApp(), core));
  for (const now of [tab, await open()]) {
    expect(now.store.getApp()).toMatchObject({ role: "business", mode: "own" });
    expect(now.store.getApp().businessPapers.map((paper) => paper.id)).toEqual([id]);
    expect(now.result(id)).toBe(t("bizNoMatch"));
  }
});

it("shows each role its own files, and an old payslip in Business until it's deleted", async () => {
  const { store } = await open();
  const { filesFor } = await import("./cupboard");
  const kinds = (app = store.getApp()) => filesFor(app).map(({ kind }) => kind);
  expect(kinds()).toEqual(["purchase_order", "invoice", "delivery_proof"]);
  expect(kinds(store.sampleApp("me"))).toEqual(["payslip", "tax"]);
  expect(kinds(store.sampleApp("delivery"))).toEqual(["payout"]);
  const { samplePaper } = await import("../app/payslip");
  expect(kinds({ ...store.getApp(), papers: [samplePaper()] })).toEqual(["purchase_order", "invoice", "delivery_proof", "payslip"]);
  // A rider who already saved a payslip or tax return keeps its file.
  const rider = store.sampleApp("delivery");
  expect(kinds({ ...rider, papers: [samplePaper()] })).toEqual(["payout", "payslip"]);
  expect(kinds({ ...rider, papers: [{ ...samplePaper(), kind: "tax" }] })).toEqual(["payout", "tax"]);
});

it("keeps confirmed business papers from the payslip answers, mentions and other roles", async () => {
  const tab = await open();
  const id = tab.prove();
  const app = tab.store.getApp();
  const { confirmedPaper, confirmedPayslips } = await import("../app/payslip");
  const { mentionable } = await import("../ask/mentions");
  expect(confirmedPaper(app)).toBeUndefined();
  expect(confirmedPayslips(app)).toEqual([]);
  expect(mentionable({ app, state: app.core }).some((item) => item.id === id)).toBe(false);
  tab.store.switchRole("me");
  expect(tab.store.getApp().businessPapers).toEqual([]);
  expect(saved.get(ME) ?? "").not.toContain(id);
});

it("opens numbers and papers saved before business papers existed, and refuses a broken one", async () => {
  const { store } = await open();
  const { businessPapers, ...old } = store.sampleApp("business");
  expect(businessPapers).toEqual([]);
  // Written out, so a later change to the format can't pass by changing both sides.
  const payslip = { id: "p1", title: "June.pdf", sample: false, status: "ready", fields: { net: "50000", paidOn: "2026-06-30" }, checked: true };
  saved.set(SHOP, JSON.stringify({ ...old, edited: true, papers: [payslip], core: { ...old.core, balance: 1_40_000 } }));
  const tab = await open();
  expect(tab.store.getStorageTrouble()).toBeNull();
  expect(tab.store.getApp()).toMatchObject({ core: { balance: 1_40_000 }, papers: [payslip], businessPapers: [] });
  expectReleased(tab, tab.prove());

  vi.spyOn(console, "error").mockImplementation(() => {});
  for (const broken of ["x", [{ kind: "payslip", fields: {} }], [{ kind: "invoice" }], [null]]) {
    saved.set(SHOP, JSON.stringify({ ...old, businessPapers: broken }));
    expect((await open()).store.getStorageTrouble()).toBe("numbers");
  }
});

it("reads the boxes, and needs a number to match and an answer about the signature", async () => {
  const { readBusinessForm } = await import("./business-review");
  const read = (kind: Parameters<typeof readBusinessForm>[1], values: Record<string, string>) => {
    const form = new FormData();
    for (const [name, value] of Object.entries(values)) form.set(name, value);
    return readBusinessForm(form, kind);
  };
  expect(read("invoice", { orderNumber: " 204 ", total: "₹1,20,000", buyer: "" })).toEqual({ fields: { orderNumber: "204", total: "120000" } });
  expect(read("purchase_order", { orderNumber: "204", daysToPay: "2.5" })).toBe("bizErrNumbers");
  expect(read("purchase_order", { orderNumber: "204", total: "-1" })).toBe("bizErrNumbers");
  expect(read("purchase_order", { buyer: "Sample Stores" })).toBe("bizErrOrder");
  expect(read("delivery_proof", { signed: "yes" })).toBe("bizErrEither");
  expect(read("delivery_proof", { orderNumber: "204" })).toBe("bizErrSigned");
  expect(read("delivery_proof", { orderNumber: "204", signed: "no" })).toEqual({ fields: { orderNumber: "204" }, signed: false });
});
