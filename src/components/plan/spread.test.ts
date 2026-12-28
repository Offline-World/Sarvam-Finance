import { describe, expect, it } from "vitest";
import { spreadLabels, type Label } from "./spread";

const GAP = 16;
const touches = (labels: Label[], lefts: number[]) =>
  lefts.some((left, i) => i > 0 && left < lefts[i - 1] + labels[i - 1].width + GAP - 0.01);

describe("names beside the line of dates", () => {
  it("stand over their dots when there is room", () => {
    expect(spreadLabels([{ at: 200, width: 100 }, { at: 600, width: 200 }], 1000, GAP)).toEqual([150, 500]);
  });
  it("stay on the line at both ends", () => {
    expect(spreadLabels([{ at: 0, width: 100 }, { at: 1000, width: 200 }], 1000, GAP)).toEqual([0, 800]);
  });
  it.each([
    ["on the same day", [{ at: 500, width: 300 }, { at: 500, width: 300 }, { at: 500, width: 300 }]],
    ["all at the end", [{ at: 990, width: 200 }, { at: 995, width: 200 }, { at: 1000, width: 320 }]],
    ["all at the start", [{ at: 0, width: 320 }, { at: 2, width: 320 }, { at: 4, width: 320 }]],
  ])("never cover each other: %s", (_, labels) => {
    const lefts = spreadLabels(labels, 1000, GAP);
    expect(touches(labels, lefts)).toBe(false);
    expect(lefts[0]).toBeGreaterThanOrEqual(0);
    expect(lefts.at(-1)! + labels.at(-1)!.width).toBeLessThanOrEqual(1000);
  });
});
