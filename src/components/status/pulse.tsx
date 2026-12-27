"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { pageAt, startPulse } from "@/status/pulse";
import { useAppState } from "../app/store";

/** Counts visits anonymously. It shows nothing. */
export function StatusPulse() {
  const page = pageAt(usePathname());
  const role = useAppState()?.role;
  const latest = useRef(role);
  useEffect(() => {
    latest.current = role;
  }, [role]);

  // The role is known once the browser has loaded. Changing it later isn't another visit.
  const ready = role !== undefined;
  useEffect(() => {
    if (page && ready) return startPulse(page, () => latest.current ?? "me");
  }, [page, ready]);
  return null;
}
