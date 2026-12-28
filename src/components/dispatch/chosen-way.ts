import { useSyncExternalStore } from "react";

const PARAM = "way";
const listeners = new Set<() => void>();

const inAddress = () => new URLSearchParams(location.search).get(PARAM);

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("popstate", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("popstate", listener);
  };
}

function setWay(id: string | null) {
  window.history.replaceState(null, "", id ? payLink(id) : location.pathname);
  listeners.forEach((listener) => listener());
}

/** Pay everyone, with one of the plan's ways already chosen. */
export const payLink = (way: string) => (way === "now" ? "/dispatch" : `/dispatch?${PARAM}=${encodeURIComponent(way)}`);

/**
 * The way being tried. It lives in the address, so the Plan page can hand one over and a reload keeps it.
 * The server draws without it: `useSearchParams` would need a Suspense hole around the whole answer.
 */
export function useChosenWay() {
  return [useSyncExternalStore(subscribe, inAddress, () => null), setWay] as const;
}
