import { describe, expect, it } from "vitest";
import { spokenRow } from "./spoken-row";

describe("spoken rows", () => {
  it("gives each sentence time in proportion to its length", () => {
    expect(spokenRow("Hi. Longer.", 10, 0)).toBe(0);
    expect(spokenRow("Hi. Longer.", 10, 2.99)).toBe(0);
    expect(spokenRow("Hi. Longer.", 10, 3)).toBe(1);
    expect(spokenRow("Hi. Longer.", 10, 9.99)).toBe(1);
  });

  it("counts written characters and recognises Hindi and Telugu punctuation", () => {
    expect(spokenRow("  हाँ।   ठीक!  ", 4, 1.59)).toBe(0);
    expect(spokenRow("  हाँ।   ठीक!  ", 4, 1.6)).toBe(1);
    expect(spokenRow("అవును. సరే!", 8, 7)).toBe(1);
  });

  it("keeps decimal amounts in the same sentence and includes unpunctuated text", () => {
    expect(spokenRow("Pay ₹1.25 today. Then wait", 20, 10)).toBe(0);
    expect(spokenRow("Pay ₹1.25 today. Then wait", 20, 19)).toBe(1);
  });

  it("has no active row with missing text or an invalid playback position", () => {
    expect(spokenRow("   ", 5, 0)).toBeNull();
    expect(spokenRow("Hi.", 0, 0)).toBeNull();
    expect(spokenRow("Hi.", Infinity, 0)).toBeNull();
    expect(spokenRow("Hi.", 5, NaN)).toBeNull();
    expect(spokenRow("Hi.", 5, -1)).toBeNull();
    expect(spokenRow("Hi.", 5, 5)).toBeNull();
  });
});
