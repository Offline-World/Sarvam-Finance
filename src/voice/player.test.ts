import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let amplitude: number;
const connect = vi.fn();
const source = vi.fn(() => ({ connect }));
const analyser = vi.fn(() => ({
  fftSize: 512, connect, getFloatTimeDomainData: (samples: Float32Array) => samples.fill(amplitude),
}));

class FakeAudio {
  static items: FakeAudio[] = [];
  src = "";
  paused = true;
  ended = false;
  onended: (() => void) | null = null;
  constructor() { FakeAudio.items.push(this); }
  async play() { this.paused = false; this.ended = false; }
  pause() { this.paused = true; }
}

class FakeContext {
  state = "suspended";
  destination = {};
  createMediaElementSource = source;
  createAnalyser = analyser;
  async resume() { this.state = "running"; }
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  FakeAudio.items = [];
  amplitude = 0.25;
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("AudioContext", FakeContext);
  vi.stubGlobal("fetch", vi.fn(async () => new Response("fake audio")));
});
afterEach(() => vi.unstubAllGlobals());

describe("answer loudness", () => {
  it("reports the current answer and retains one source and analyser across replays", async () => {
    const { playAnswer, unlockPlayer } = await import("./player");
    unlockPlayer();
    unlockPlayer();
    const first = playAnswer("turn", "signed answer");
    expect(first.level()).toBe(0);
    await vi.waitFor(() => expect(FakeAudio.items[0].src).toMatch(/^blob:/));
    expect(first.level()).toBe(0.25);
    amplitude = 2;
    expect(first.level()).toBe(1);
    first.stop();
    await first.done;
    expect(first.level()).toBe(0);

    amplitude = 0.5;
    const second = playAnswer("turn", "signed answer");
    expect(second.level()).toBe(0.5);
    expect(first.level()).toBe(0);
    expect(FakeAudio.items).toHaveLength(1);
    expect(source).toHaveBeenCalledExactlyOnceWith(FakeAudio.items[0]);
    expect(analyser).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(1);
    const audio = FakeAudio.items[0];
    audio.ended = true;
    audio.onended?.();
    await second.done;
    expect(second.level()).toBe(0);
  });

  it("keeps playback available when Web Audio is unavailable", async () => {
    vi.stubGlobal("AudioContext", undefined);
    const { playAnswer } = await import("./player");
    const playing = playAnswer("turn", "signed answer");
    await vi.waitFor(() => expect(FakeAudio.items[0].src).toMatch(/^blob:/));
    expect(playing.level()).toBe(0);
    FakeAudio.items[0].onended?.();
    await playing.done;
    expect(source).not.toHaveBeenCalled();
  });
});
