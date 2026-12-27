import { expect, it, vi } from "vitest";
import { samplePaper } from "../app/payslip";
import { moneyState } from "../app/plan";
import { sampleApp, type AppState } from "../app/store";
import { askServer } from "./live";
import { mentionable, readMentions, type Mention } from "./mentions";
import { understand } from "./understand";

const items: Mention[] = [
  { id: "rent", name: "Rent", type: "bill" },
  { id: "may", name: "Rent May", type: "paper" },
];
const twoPapers: AppState = {
  ...sampleApp(),
  papers: ["a", "b"].map((id) => ({ ...samplePaper(), id, title: "payslip.pdf", status: "ready" as const })),
};

it("points only at the longest name that fits", () => {
  expect(readMentions("What is on @Rent May?", items)).toEqual({ question: "What is on Rent May?", named: [items[1]] });
  expect(readMentions("Is @Rent on @Rent May?", items).named).toEqual(items);
  expect(readMentions("mail me@home about @Rent", items)).toEqual({ question: "mail me@home about Rent", named: [items[0]] });
});

it("tells papers with the same file name apart", () => {
  const papers = mentionable({ app: twoPapers, state: moneyState(twoPapers) }).filter(({ type }) => type === "paper");
  expect(papers.map(({ name }) => name)).toEqual(["payslip.pdf", "payslip.pdf (2)"]);
  expect(readMentions("Net pay on @payslip.pdf (2)?", papers).named.map(({ id }) => id)).toEqual(["b"]);
});

it("answers from the paper pointed at, with and without AI", async () => {
  const mentioned = [{ id: "b", type: "paper" as const }];
  expect(understand("Net pay?", { today: twoPapers.core.today, turns: [], mentioned })).toMatchObject({ tool: "document", paperId: "b" });

  const sent = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response(null, { status: 503 }));
  vi.stubGlobal("fetch", sent);
  const send = (mentions: string[]) =>
    askServer({ turnId: "t", text: "Net pay?", app: twoPapers, language: "en", state: moneyState(twoPapers), mentions, before: [] }, new AbortController().signal, () => {});
  await send(["b"]);
  await send([]);
  vi.unstubAllGlobals();
  const ids = sent.mock.calls.map(([, init]) => JSON.parse(String(init.body)).payslips.map(({ id }: { id: string }) => id));
  expect(ids).toEqual([["b"], ["a", "b"]]);
});
