import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { FILMS, storyFacts, TAGS } from "./story";

it("tells the story with the engine's own figures", () => {
  expect(storyFacts()).toEqual({ price: 40_000, boughtOn: "2027-01-02", lowest: -21_820, lowestOn: "2027-02-01", waitUntil: "2027-10-02" });
  expect(TAGS.map(({ amount }) => amount)).toEqual([16_000, 4_200, 4_867]);
});

it("only offers a film that is there", () => {
  for (const { src, seconds } of Object.values(FILMS)) {
    expect(existsSync(`public${src}`), src).toBe(true);
    expect(seconds).toBeGreaterThan(0);
  }
});
