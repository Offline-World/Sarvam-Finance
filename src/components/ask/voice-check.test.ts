import { afterEach, expect, it, vi } from "vitest";
import { formatDate, translate, type Language } from "@/i18n";
import { moneyState } from "../app/plan";
import { sampleApp } from "../app/store";
import type { AppView } from "../app/use-app";
import { askServer, type CardEvent } from "./live";
import { voiceCheckLines } from "./voice-check-lines";

const app = sampleApp("business", "en");
const plan = { state: moneyState(app), orders: app.orders };
const words = (language: Language): Pick<AppView, "date" | "t"> => ({
  t: (key, values) => translate(language, key, values),
  date: (value, options) => value === null ? "" : formatDate(value, language, options),
});
const card = (tool: CardEvent["tool"], inputs: CardEvent["inputs"]): CardEvent => ({
  type: "card", tool, inputs, facts: {}, sample: true, referenceDate: "2026-12-26",
});
const payment = card("check_dispatch", {
  date: "2027-01-08", changes: [{ id: "order-204", date: "2027-01-11", released: true }],
});
const purchase = card("check_purchase", { price: 40_000, payOn: "2027-02-03" });

afterEach(() => vi.unstubAllGlobals());

it.each(["en", "hi", "te"] as const)("shows the plan's order, weekday, date and amount in %s", (language) => {
  const copy = words(language);
  const [line] = voiceCheckLines(payment, plan, copy);
  expect(line).toContain(copy.t("voiceCheckOrder", { n: "204" }));
  expect(line).toContain(copy.date("2027-01-11", { weekday: "short", day: "numeric", month: "short" }));
  expect(line).toContain("₹1,20,000");
});

it("uses the amount and date from the purchase, and skips read-only cards", () => {
  expect(voiceCheckLines(purchase, plan, words("en"))).toEqual(["You pay · Wed, 3 Feb · ₹40,000"]);
  expect(voiceCheckLines(card("check_dispatch", { date: "2027-01-08" }), plan, words("en"))).toEqual([]);
  expect(voiceCheckLines(card("get_overview", {}), plan, words("en"))).toEqual([]);
});

function fakeTurn(card: CardEvent) {
  const sse = [card, { type: "text", text: "A different number in the reply: ₹99,999.", language: "en", speech: "signed" }, { type: "done" }]
    .map(({ type, ...body }) => `event: ${type}\ndata: ${JSON.stringify({ turnId: "voice", ...body })}\n\n`).join("");
  const fetch = vi.fn().mockResolvedValue(new Response(sse));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const question = { turnId: "voice", text: "What if order 204 pays Monday?", app, language: "en" as const, state: plan.state, mentions: [], before: [] };

it("keeps the dispatch input and releases the same streamed answer only after Yes", async () => {
  const fetch = fakeTurn(payment);
  const approval = Promise.withResolvers<void>();
  const arrived = Promise.withResolvers<CardEvent>();
  const obtained = vi.fn();
  const response = askServer(question, new AbortController().signal, () => {}, (event) => {
    arrived.resolve(event);
    return approval.promise;
  }).then(obtained);
  expect(await arrived.promise).toMatchObject({ inputs: payment.inputs });
  expect(obtained).not.toHaveBeenCalled();

  approval.resolve();
  await response;
  expect(obtained).toHaveBeenCalledWith({
    result: { tool: "message", dispatch: payment.inputs, picture: { kind: "dispatch", request: payment.inputs } },
    reply: { text: expect.stringContaining("₹99,999"), language: "en", speech: "signed" },
  });
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("discards a buffered speech answer when the person changes the transcript", async () => {
  fakeTurn(purchase);
  const work = new AbortController();
  const response = askServer(question, work.signal, () => {}, () => { work.abort(); });
  await expect(response).rejects.toMatchObject({ name: "AbortError" });
});
