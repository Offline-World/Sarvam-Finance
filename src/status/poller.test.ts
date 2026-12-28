import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPoller, type Poller } from "./poller";

const KEY = "a-long-made-up-key-for-tests";
const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
const kept = new Map<string, string>();
const fetch = vi.fn();
const figures = (time: number) => Response.json({ site: { time } });
let poller: Poller;
let stop = () => {};
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  kept.clear();
  page.visibilityState = "visible";
  fetch.mockReset().mockImplementation(async () => figures(1));
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("document", page);
  vi.stubGlobal("navigator", { onLine: true });
  vi.stubGlobal("sessionStorage", { getItem: (name: string) => kept.get(name) ?? null, setItem: (name: string, value: string) => kept.set(name, value), removeItem: (name: string) => kept.delete(name) });
  vi.spyOn(console, "warn").mockImplementation(() => {});
  poller = createPoller();
  stop = poller.start();
});
afterEach(() => {
  stop();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("asks for the key first, then sends it in a header and never in the address", async () => {
  expect(poller.board().phase).toBe("key");
  expect(fetch).not.toHaveBeenCalled();
  poller.enter(` ${KEY} `);
  await wait(0);
  const [address, { headers }] = fetch.mock.calls[0];
  expect(address).toBe("/api/status");
  expect(headers).toEqual({ "x-status-key": KEY });
  expect(poller.board()).toMatchObject({ phase: "shown", status: { site: { time: 1 } } });
  expect([...kept.values()]).toEqual([KEY]);
});

it.each([[401, "wrong"], [429, "wait"], [404, "off"]])("forgets the key and stops after a %i", async (status, refused) => {
  poller.enter(KEY);
  await wait(0);
  fetch.mockImplementation(async () => new Response(null, { status }));
  await wait(5_000);
  expect(poller.board()).toEqual({ phase: "key", refused, idle: false });
  expect(kept.size).toBe(0);
  fetch.mockClear();
  await wait(60_000);
  expect(fetch).not.toHaveBeenCalled();
});

describe("refreshing", () => {
  beforeEach(async () => {
    poller.enter(KEY);
    await wait(0);
    fetch.mockClear();
  });

  it("happens every 5 seconds, and not while hidden", async () => {
    await wait(15_000);
    expect(fetch).toHaveBeenCalledTimes(3);
    page.visibilityState = "hidden";
    await wait(60_000);
    expect(fetch).toHaveBeenCalledTimes(3);
    page.visibilityState = "visible";
    page.dispatchEvent(new Event("visibilitychange"));
    expect(fetch).toHaveBeenCalledTimes(4);
  });
  it("keeps the last figures and their time when it fails, says so, and recovers", async () => {
    const before = poller.board();
    fetch.mockRejectedValue(new TypeError("Failed to fetch"));
    await wait(5_000);
    expect(poller.board()).toEqual({ ...before, trouble: "The site can't be reached." });
    fetch.mockImplementation(async () => figures(2));
    await wait(5_000);
    expect(poller.board()).toMatchObject({ status: { site: { time: 2 } } });
    expect(poller.board().trouble).toBeUndefined();
    expect(poller.board().updatedAt).toBeGreaterThan(before.updatedAt!);
  });
  it("slows to once a minute when nobody is there, and speeds up when someone is", async () => {
    await wait(16 * 60_000);
    expect(poller.board().idle).toBe(true);
    fetch.mockClear();
    await wait(5 * 60_000);
    expect(fetch).toHaveBeenCalledTimes(5);
    page.dispatchEvent(new Event("pointermove"));
    expect(poller.board().idle).toBe(false);
    await wait(10_000);
    expect(fetch).toHaveBeenCalledTimes(8);
  });
});
