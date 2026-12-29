import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { translate, type TextKey, type Values } from "@/i18n";
import { formatDate } from "@/i18n/format";
import { runTool } from "@/agent/tools";
import type { ShownRole } from "@/lib/money/roles";
import { whatIf } from "@/lib/money/explain";
import { sampleStateForRole } from "@/lib/money/samples";
import type { Turn } from "../app/store";
import type { AppView } from "../app/use-app";
import { AnswerPicture, pictureSubject, type Picture } from "./answer-picture";
import { toCard, type CardEvent } from "./live";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

/** The words of the picture an answer gets, as the assistant's tool and inputs would make it. */
function words(role: ShownRole, tool: CardEvent["tool"], inputs: object, compared?: object[]): string {
  const card = toCard({ type: "card", tool, inputs, facts: {}, compared, sample: true, referenceDate: "2026-12-26" } as CardEvent, "");
  const picture = (card as { picture?: Picture }).picture!;
  const view = {
    t: (key: TextKey, values?: Values) => translate("en", key, values), date: (on: string | null) => (on ? formatDate(on, "en", { year: true }) : ""),
    longDate: (on: string) => formatDate(on, "en"), language: "en", app: { role, orders: [] },
  } as unknown as AppView;
  const turn = { id: "t", state: sampleStateForRole(role) } as Turn;
  return renderToStaticMarkup(<AnswerPicture picture={picture} turn={turn} view={view} />).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

it("shows Friday's payroll, and offers a smaller supplier payment, never less pay for staff", () => {
  const text = words("business", "check_dispatch", { date: "2027-01-08" });
  expect(text).toMatch(/Payroll -₹85,000 Too low/);
  expect(text).toMatch(/₹10,000 Not safe/);
  expect(text).toMatch(/Supplier advance At most ₹25,000/);
  expect(text).not.toMatch(/Payroll At most|70,000/);
});

it("shows before and after when the buyer pays earlier", () => {
  const text = words("business", "check_dispatch", { date: "2027-01-08", changes: [{ id: "order-204", date: "2027-01-07", released: true }] });
  expect(text).toMatch(/As planned · Left on 8 January 2027 ₹10,000 Not safe With that change · Left on 8 January 2027 ₹1,30,000 Safe/);
  expect(text).toMatch(/Payroll -₹85,000 Clears/);
  expect(text).not.toContain("At most");
});

it("shows both weeks on the slow week's tightest day", () => {
  const text = words("delivery", "check_slow_week", {});
  expect(text).toMatch(/Usual week · 11 January 2027 ₹1,080 Slow week · 11 January 2027 -₹420/);
  expect(text).toContain("₹1,420 more would keep you safe");
});

it("shows a change to the plan, and only the goals that move", () => {
  const rent = words("me", "what_if", { amounts: [{ id: "rent", perMonth: 19_000 }] });
  expect(rent).toMatch(/Left each month As planned ₹3,208 With that change ₹208/);
  expect(rent).not.toContain("New laptop");
  expect(words("me", "what_if", { amounts: [{ id: "gym", perMonth: 0 }] })).toMatch(/New laptop 2 June 2028 → 2 May 2028/);
});

it("fills in the same day as the tool when the model leaves it out", () => {
  expect(words("me", "what_if", { oneOff: { direction: "out", amount: 12_000 } })).toMatch(/Pay ₹12,000 on 26 December ₹3,240 left/);
});

it("takes what the rider got as the whole payout, not as a cut", async () => {
  // Usually ₹5,200 with ₹1,080 on the tightest day, so ₹3,000 leaves -₹1,120 and is ₹2,120 short of the ₹1,000 minimum.
  expect(await runTool(sampleStateForRole("delivery"), "check_slow_week", { earned: 3_000 })).toMatchObject({
    status: "ok", facts: { usualPayout: 5_200, slowPayout: 3_000, slowTightest: { left: -1_120 }, extraNeeded: 2_120 },
  });
  expect(words("delivery", "check_slow_week", { earned: 3_000 })).toContain("₹2,120 more would keep you safe");
  expect(await runTool(sampleStateForRole("delivery"), "check_slow_week", { drop: 1_000 })).toMatchObject({ facts: { slowPayout: 4_200 } });
  expect(await runTool(sampleStateForRole("delivery"), "check_slow_week", { drop: 1_000, earned: 3_000 })).not.toMatchObject({ status: "ok" });
});

it("says which plan the heading is about", () => {
  expect(pictureSubject({ kind: "dispatch", request: { date: "2027-01-08" } })).toBe("picPlanned");
  expect(pictureSubject({ kind: "dispatch", request: { date: "2027-01-08", changes: [{ id: "advance", amount: 25_000 }] } })).toBe("picChanged");
  expect(pictureSubject({ kind: "slowWeek", payout: 3_000 })).toBe("picSlow");
  expect(pictureSubject({ kind: "whatIf", change: {} })).toBe("picChanged");
});

const trip = (date: string, more: object = {}) => ({ oneOff: { direction: "out", amount: 20_000, date }, ...more });

it("shows every way that was compared, what goes wrong first, on one year", () => {
  const text = words("me", "what_if", {}, [trip("2027-02-01", { monthlySaving: 0 }), trip("2027-02-01"), trip("2027-02-01")]);
  const unsafe = text.indexOf("Pay ₹20,000 on 1 February -₹1,820");
  const safe = text.search(/Pay ₹20,000 on 1 February \+ Pause saving ₹[\d,]+ left/);
  expect(unsafe).toBeGreaterThan(-1);
  expect(safe).toBeGreaterThan(unsafe);
  expect(text).toContain("Your balance, every day for a year");
  expect(text).not.toContain("Priya’s idea");
});

it("compares monthly changes by what they leave each month", () => {
  const text = words("me", "what_if", {}, [{ amounts: [{ id: "gym", perMonth: 0 }] }, { amounts: [{ id: "eating-out", perMonth: 3_867 }] }]);
  expect(text).toMatch(/Left each month As planned ₹3,208 Gym at ₹0 a month ₹4,708 Eating out at ₹3,867 a month ₹4,20\d/);
  expect(text).not.toMatch(/₹[\d,]+ left/);
});

it("adds a safe way when none that was asked about is", () => {
  expect(words("me", "what_if", trip("2027-02-01"))).toMatch(/-₹1,820 .+ Priya’s idea: If you wait until 2 \w+ ₹[\d,]+ left/);
});

it("works from another bank balance when they ask about one", () => {
  // ₹18,000 is in the bank and ₹10,240 of it is free, so ₹7,000 more makes ₹17,240 free.
  expect(words("me", "what_if", trip("2026-12-26", { balanceToday: 25_000 }))).toMatch(/With ₹25,000 in the bank \+ Pay ₹20,000 on 26 December ₹2,240 left/);
  expect(whatIf(sampleStateForRole("me"), { balanceToday: 25_000 })).toMatchObject({ before: { tightestDay: { amount: 15_240 } }, after: { tightestDay: { amount: 22_240 } } });
});

it("puts two things to pay for side by side", () => {
  const text = words("me", "check_purchase", {}, [{ price: 40_000 }, { price: 5_000 }]);
  expect(text).toMatch(/₹40,000: If you wait until .+ ₹5,000: If you buy today/);
});
