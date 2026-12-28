import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pageAt, startPulse } from "./pulse";
import { PULSE_MS } from "./shared";

const fetch = vi.fn(async (...sent: [string, RequestInit]) => new Response(sent && null, { status: 204 }));
const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
const sent = () => fetch.mock.calls.map(([, { body }]) => JSON.parse(String(body)));
let stop = () => {};

beforeEach(() => {
  vi.useFakeTimers();
  page.visibilityState = "visible";
  fetch.mockClear();
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("document", page);
  vi.stubGlobal("navigator", { doNotTrack: null });
});
afterEach(() => {
  stop();
  vi.unstubAllGlobals();
});

describe("what a tab sends", () => {
  it("is a random ID, a page name, a role and whether it is a view, and nothing else", () => {
    stop = startPulse("plan", () => "business");
    expect(sent()).toEqual([{ id: expect.stringMatching(/^[0-9a-f]{32}$/), page: "plan", role: "business", view: true }]);
    const [address, options] = fetch.mock.calls[0];
    expect(address).toBe("/api/pulse");
    expect(options).toMatchObject({ credentials: "omit", referrerPolicy: "origin" });
  });
  it("counts one view, then says it is still open", () => {
    stop = startPulse("ask", () => "me");
    vi.advanceTimersByTime(PULSE_MS * 2);
    expect(sent().map(({ view }) => view)).toEqual([true, false, false]);
    expect(new Set(sent().map(({ id }) => id)).size).toBe(1);
  });
  it("is nothing while the tab is hidden, and the view is counted once it is seen", () => {
    page.visibilityState = "hidden";
    stop = startPulse("ask", () => "me");
    vi.advanceTimersByTime(PULSE_MS * 3);
    expect(fetch).not.toHaveBeenCalled();
    page.visibilityState = "visible";
    page.dispatchEvent(new Event("visibilitychange"));
    expect(sent()).toEqual([expect.objectContaining({ view: true })]);
  });
  it.each([["Do Not Track", { doNotTrack: "1" }], ["Global Privacy Control", { doNotTrack: null, globalPrivacyControl: true }]])("is nothing with %s", (_, navigator) => {
    vi.stubGlobal("navigator", navigator);
    stop = startPulse("ask", () => "me");
    vi.advanceTimersByTime(PULSE_MS * 3);
    page.dispatchEvent(new Event("visibilitychange"));
    expect(fetch).not.toHaveBeenCalled();
  });
  it("never troubles the app when it fails", async () => {
    fetch.mockRejectedValueOnce(new TypeError("offline"));
    expect(() => (stop = startPulse("ask", () => "me"))).not.toThrow();
    await vi.advanceTimersByTimeAsync(PULSE_MS);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

it("only knows the pages on the list", () => {
  expect(["/", "/today", "/privacy", "/status", "/home", "/plan/secret", "/nothing"].map(pageAt)).toEqual(["home", "today", "privacy", null, null, null, null]);
});
