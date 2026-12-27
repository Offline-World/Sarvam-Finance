import type { ShownRole } from "@/lib/money/roles";
import { PAGES, PULSE_MS, type CountedPage, type Pulse } from "./shared";

/** The browser's side of counting visits. The Privacy page lists what is sent, so change both together. */

/** The page's name from the fixed list. Null for the status page and for addresses that don't exist, which aren't counted. */
export function pageAt(path: string): CountedPage | null {
  if (path === "/") return "home";
  return PAGES.find((page) => page !== "home" && path === `/${page}`) ?? null;
}

/** Do Not Track or Global Privacy Control is on. */
function asksNotToBeCounted(): boolean {
  const { doNotTrack, globalPrivacyControl } = navigator as Navigator & { globalPrivacyControl?: boolean };
  return doNotTrack === "1" || globalPrivacyControl === true;
}

let tabId: string | undefined;

/** Random, and only in this page's memory. Loading the page again makes a new one. */
function thisTab(): string {
  tabId ??= Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return tabId;
}

function send(pulse: Pulse) {
  fetch("/api/pulse", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(pulse),
    credentials: "omit",
    // Without this, the browser would add the full address of the page.
    referrerPolicy: "origin",
    keepalive: true,
  }).catch(() => {
    // Offline or blocked. Counting is never worth troubling the person for.
  });
}

/** Count one page view, then say "still open" now and then, only while the tab can be seen. Returns how to stop. */
export function startPulse(page: CountedPage, role: () => ShownRole): () => void {
  if (asksNotToBeCounted()) return () => {};
  let view = true;
  let last = 0;
  const beat = () => {
    if (document.visibilityState !== "visible") return;
    send({ id: thisTab(), page, role: role(), view });
    view = false;
    last = Date.now();
  };
  const onVisible = () => {
    if (view || Date.now() - last >= PULSE_MS) beat();
  };
  beat();
  const timer = setInterval(beat, PULSE_MS);
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
  };
}
