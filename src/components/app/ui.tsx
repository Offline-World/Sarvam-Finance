"use client";

import {
  Add01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Calendar03Icon,
  Chat01Icon,
  DashboardSquare01Icon,
  File02Icon,
  PiggyBankIcon,
  ReloadIcon,
  StopIcon,
  Settings02Icon,
  Tick02Icon,
  Alert02Icon,
  VolumeHighIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { formatMoney } from "@/i18n";
import GlideSelect, { type GlideSelectProps } from "../reactbits/GlideSelect";
import SquishSwitch, { type SquishSwitchProps } from "../reactbits/SquishSwitch";
import type { AppView } from "./use-app";

const icons = {
  today: DashboardSquare01Icon,
  ask: Chat01Icon,
  savings: PiggyBankIcon,
  papers: File02Icon,
  plan: Settings02Icon,
  safe: Tick02Icon,
  unsafe: Alert02Icon,
  previous: ArrowLeft01Icon,
  next: ArrowRight01Icon,
  listen: VolumeHighIcon,
  stop: StopIcon,
  replay: ReloadIcon,
  add: Add01Icon,
  calendar: Calendar03Icon,
} satisfies Record<string, IconSvgElement>;
export type IconName = keyof typeof icons;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <HugeiconsIcon icon={icons[name]} size={size} strokeWidth={2} aria-hidden="true" className="icon" />;
}

/** Safe or not is always an icon and a word, never colour alone. */
export function Safety({ safe, t }: { safe: boolean; t: AppView["t"] }) {
  return (
    <span className={`safety ${safe ? "is-safe" : "is-unsafe"}`}>
      <Icon name={safe ? "safe" : "unsafe"} size={18} />
      {t(safe ? "safe" : "notSafe")}
    </span>
  );
}

type ButtonProps = ComponentProps<"button"> & { look?: "main" | "plain" | "link" | "icon" };

export function Button({ look = "plain", className = "", type = "button", ...props }: ButtonProps) {
  return <button type={type} className={`button button-${look} ${className}`} {...props} />;
}

/** A very large, light amount. */
export function BigAmount({ amount, className = "" }: { amount: number; className?: string }) {
  const [sign, digits] = formatMoney(amount).split("₹");
  return (
    <span className={`big-amount ${className}`}>
      {sign}
      <span className="rupee">₹</span>
      {digits}
    </span>
  );
}

export function Section({ className = "", ...props }: ComponentProps<"section">) {
  return <section className={`section ${className}`} {...props} />;
}

/** The dropdown used across the app, in the app's colours. */
export function Select(props: Omit<GlideSelectProps, "size" | "radius">) {
  return (
    <GlideSelect
      size="lg"
      radius={10}
      accentColor="var(--ink)"
      surfaceColor="var(--card)"
      highlightColor="var(--hover)"
      textColor="var(--ink)"
      {...props}
    />
  );
}

export function Switch(props: Pick<SquishSwitchProps, "checked" | "onChange" | "disabled" | "ariaLabel">) {
  return (
    <SquishSwitch
      width={56}
      height={32}
      radius={10}
      trackColor="var(--edge)"
      trackOnColor="var(--ink)"
      thumbColor="var(--card)"
      thumbOnColor="var(--accent)"
      {...props}
    />
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

/** "₹40,000", "40,000" and "40000" all mean the same. Empty or unreadable text gives NaN. */
export function readNumber(value: FormDataEntryValue | null): number {
  const text = String(value ?? "").replace(/[₹,\s]/g, "");
  return text === "" ? NaN : Number(text);
}

export function Dialog({ onClose, label, children }: { onClose: () => void; label: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      {children}
    </dialog>
  );
}
