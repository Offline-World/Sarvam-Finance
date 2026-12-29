import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { formatDate, translate } from "@/i18n";
import { moneyState } from "./plan";
import { sampleApp } from "./store";
import { PaperReview } from "./paper-review";
import { samplePaper, sumsDiffer } from "./payslip";
import type { Paper } from "./store";
import type { AppView } from "./use-app";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

vi.stubGlobal("matchMedia", () => ({ matches: true }));

/** The sample payslip with other figures: gross 72,000 less 7,000 is 65,000. */
function screen(fields: Paper["fields"], status: Paper["status"]): string {
  const sample = samplePaper();
  const paper: Paper = { ...sample, checked: true, status, fields: { ...sample.fields, ...fields } };
  const app = { ...sampleApp("en"), papers: [paper] };
  const view = {
    app, state: moneyState(app), savedState: moneyState(app), language: "en",
    t: (key, values) => translate("en", key, values),
    date: (date) => formatDate(date!, "en"), longDate: (date) => formatDate(date, "en"),
  } as AppView;
  return renderToStaticMarkup(<PaperReview view={view} paper={paper} onFile={() => {}} onClose={() => {}} />);
}
const confirmOff = /type="submit"[^>]*disabled/;

it("blocks Confirm while gross less deductions isn't the net pay", () => {
  const page = screen({ net: "80000" }, "needs_review");
  expect(page).toMatch(confirmOff);
  expect(page).toContain("Gross pay minus deductions doesn’t equal the take-home pay.");
  expect(screen({}, "needs_review")).not.toMatch(confirmOff);
});

it("never offers a salary from a payslip that disagrees with itself, even one confirmed earlier", () => {
  expect(screen({ net: "80000" }, "ready")).not.toContain("Update salary");
  expect(screen({ gross: "87000", net: "80000" }, "ready")).toContain("80,000");
  expect(screen({ gross: "87000", net: "80000" }, "ready")).toMatch(/note row between/);
  expect(screen({ net: "80000" }, "ready")).not.toMatch(/note row between/);
});

it("treats a rounding rupee as a match", () => {
  expect(sumsDiffer({ gross: "72000", deductions: "7000", net: "65001" }, undefined)).toBe(false);
});
