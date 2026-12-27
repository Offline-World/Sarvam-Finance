import type { Status } from "./shared";

/** Fetches the figures again and again for the status page, and keeps the last ones when that fails. */

const REFRESH_MS = 5_000;
/** Left open all day at five seconds, the page alone would use up Redis's free plan. */
const IDLE_REFRESH_MS = 60_000;
const IDLE_AFTER_MS = 15 * 60_000;
const TIMEOUT_MS = 12_000;
const KEY_PLACE = "pennyflow-status-key";

export type Refusal = "wrong" | "wait" | "off";

export interface Board {
  /** "key" asks for the key, "loading" is before the first figures. */
  phase: "key" | "loading" | "shown";
  refused?: Refusal;
  status?: Status;
  /** When the figures shown arrived, in milliseconds. */
  updatedAt?: number;
  /** Why the last try failed. While it is set, the figures are old. */
  trouble?: string;
  idle: boolean;
}

/** Shown on the server and until the browser has loaded. */
export const FIRST: Board = { phase: "loading", idle: false };

export function createPoller() {
  let board = FIRST;
  let key: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  let busy = false;
  let touchedAt = 0;
  const listeners = new Set<() => void>();
  const show = (next: Board) => {
    board = next;
    listeners.forEach((listener) => listener());
  };

  function askForKey(refused?: Refusal) {
    key = null;
    sessionStorage.removeItem(KEY_PLACE);
    clearTimeout(timer);
    show({ phase: "key", refused, idle: false });
  }

  async function refresh() {
    clearTimeout(timer);
    if (!running || busy || !key || document.visibilityState !== "visible") return;
    busy = true;
    const used = key;
    try {
      const response = await fetch("/api/status", { headers: { "x-status-key": used }, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (response.status === 401) return askForKey("wrong");
      if (response.status === 429) return askForKey("wait");
      if (response.status === 404) return askForKey("off");
      if (!response.ok) throw new Error(`The site answered with error ${response.status}.`);
      const status = (await response.json()) as Status;
      sessionStorage.setItem(KEY_PLACE, used);
      show({ phase: "shown", status, updatedAt: Date.now(), idle: Date.now() - touchedAt > IDLE_AFTER_MS });
    } catch (error) {
      console.warn("The figures couldn't be refreshed", error);
      const trouble = !navigator.onLine ? "This device is offline."
        : error instanceof DOMException && error.name === "TimeoutError" ? "The site took too long to answer."
          : error instanceof TypeError ? "The site can't be reached." : String((error as Error).message);
      show({ ...board, trouble });
    } finally {
      busy = false;
      if (running && key) timer = setTimeout(refresh, board.idle && !board.trouble ? IDLE_REFRESH_MS : REFRESH_MS);
    }
  }

  /** Someone is at the page, so go back to refreshing often. */
  function touch() {
    touchedAt = Date.now();
    if (!board.idle) return;
    show({ ...board, idle: false });
    void refresh();
  }

  const onVisible = () => void refresh();
  const EVENTS = ["pointermove", "pointerdown", "keydown", "scroll"] as const;

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    board: () => board,
    refresh,
    forget: () => askForKey(),
    enter(typed: string) {
      const next = typed.trim();
      // A header can only hold plain characters, so a key with any other can't be right.
      if (!/^[\x21-\x7e]+$/.test(next)) return askForKey("wrong");
      key = next;
      touchedAt = Date.now();
      show(FIRST);
      void refresh();
    },
    start() {
      running = true;
      touchedAt = Date.now();
      document.addEventListener("visibilitychange", onVisible);
      EVENTS.forEach((name) => document.addEventListener(name, touch, { passive: true }));
      key ??= sessionStorage.getItem(KEY_PLACE);
      if (key) void refresh();
      else askForKey();
      return () => {
        running = false;
        clearTimeout(timer);
        document.removeEventListener("visibilitychange", onVisible);
        EVENTS.forEach((name) => document.removeEventListener(name, touch));
      };
    },
  };
}
export type Poller = ReturnType<typeof createPoller>;
