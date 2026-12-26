import { describe, expect, it } from "vitest";
import { isSilent } from "./silence";

const RATE = 16_000;
const tone = (seconds: number, volume: number) =>
  Float32Array.from({ length: RATE * seconds }, (_, i) => volume * Math.sin(i / 5));

describe("silence check", () => {
  it("catches silence, faint hiss and an empty recording", () => {
    expect(isSilent(new Float32Array(RATE), RATE)).toBe(true);
    expect(isSilent(tone(1, 0.002), RATE)).toBe(true);
    expect(isSilent(new Float32Array(0), RATE)).toBe(true);
  });
  it("lets one short word through a quiet recording", () => {
    const samples = new Float32Array(RATE * 5);
    samples.set(tone(0.2, 0.05), RATE * 3);
    expect(isSilent(samples, RATE)).toBe(false);
  });
});
