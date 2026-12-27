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

/** Opens the device's file picker for a payslip. */
export function FileButton({ look = "main", disabled, onFile, children }: {
  look?: "main" | "plain";
  disabled?: boolean;
  onFile: (file: File) => void;
  children: ReactNode;
}) {
  return (
    <label className={`button button-${look} ${disabled ? "is-off" : ""}`}>
      {children}
      <input
        type="file"
        className="visually-hidden"
        accept="application/pdf,image/png,image/jpeg"
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Choosing the same file again should work too.
          event.target.value = "";
          if (file) onFile(file);
        }}
      />
    </label>
  );
}

/** A very large amount, in the station lettering. */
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
      radius={3}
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
      radius={3}
      trackColor="var(--edge)"
      trackOnColor="var(--ink)"
      thumbColor="var(--card)"
      thumbOnColor="var(--accent)"
      {...props}
    />
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="field-hint">{hint}</small>}
    </label>
  );
}

const UNITS: Record<string, number> = { k: 1_000, thousand: 1_000, lac: 1_00_000, lakh: 1_00_000, cr: 1_00_00_000, crore: 1_00_00_000 };

/** "₹40,000", "40000" and "40k" all mean the same. Empty or unreadable text gives NaN. */
export function readNumber(value: FormDataEntryValue | null): number {
  const text = String(value ?? "").toLowerCase().replace(/[₹,\s]/g, "");
  const short = /^(\d+(?:\.\d+)?)(k|thousand|lac|lakh|cr|crore)s?$/.exec(text);
  if (short) return Math.round(Number(short[1]) * UNITS[short[2]]);
  return text === "" ? NaN : Number(text);
}

export function Dialog({ onClose, label, wide, children }: { onClose: () => void; label: string; wide?: boolean; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement as HTMLElement | null;
    element?.showModal();
    return () => {
      element?.close();
      if (opener?.isConnected) opener.focus();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className={wide ? "is-wide" : undefined}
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
