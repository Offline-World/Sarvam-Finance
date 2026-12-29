import { expect, it } from "vitest";
import { readAmount, readTotal } from "./heard";

it.each(["-10000", "−10000", "₹-10,000", "-₹10,000", "minus 10,000", "माइनस 10,000", "మైనస్ 10,000"])("asks again instead of taking %s as money they have", (said) => {
  expect(readAmount(said)).toBeNull();
  expect(readTotal(said)).toBeNull();
});
it("still reads ordinary amounts and dashes", () => {
  expect([readAmount("10,000"), readAmount("rent-10000"), readAmount("₹45,000")]).toEqual([10_000, 10_000, 45_000]);
});
