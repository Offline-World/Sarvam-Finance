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
import { formatMoney, type TextKey } from "@/i18n";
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

/** Commas only where they belong, as in 1,40,000 or 140,000. */
const COMMAS = /^-?\d{1,3}(,\d{2,3})*,\d{3}(\.\d+)?$/;
/** ₹1,000 crore. More than this is a slip of the finger, and no longer fits on a screen. */
const MOST = 1e10;

/**
 * "₹40,000", "40000" and "40k" all mean the same. Empty or unreadable text gives NaN.
 * A comma in the wrong place is unreadable: "1000,50" would otherwise become a hundred times as much.
 */
export function readNumber(value: FormDataEntryValue | null): number {
  const amount = readAny(value);
  return Math.abs(amount) <= MOST ? amount : NaN;
}

/** A number that can be read but is too large to use, so nobody is told it should be 0 or more. */
export const isTooLarge = (value: FormDataEntryValue | null) => Math.abs(readAny(value)) > MOST;

function readAny(value: FormDataEntryValue | null): number {
  const typed = String(value ?? "").toLowerCase().replace(/[₹\s]/g, "");
  if (typed.includes(",") && !COMMAS.test(typed)) return NaN;
  const text = typed.replaceAll(",", "");
  const short = /^(\d+(?:\.\d+)?)(k|thousand|lac|lakh|cr|crore)s?$/.exec(text);
  return short ? Math.round(Number(short[1]) * UNITS[short[2]]) : text === "" ? NaN : Number(text);
}

const LAST_YEAR = 2100;

/** Something typed that can't be read. Said before any other mistake, so it is never mistaken for an empty box. */
export function unreadable(form: HTMLFormElement): TextKey | null {
  const boxes = [...form.querySelectorAll("input")];
  const typed = boxes.filter((box) => box.inputMode === "numeric" && box.value.trim());
  if (typed.some((box) => isTooLarge(box.value))) return "errTooLarge";
  // ₹0.50 would be kept, and shown everywhere as ₹0 or ₹1.
  if (typed.some((box) => readNumber(box.value) > 0 && readNumber(box.value) < 1)) return "errUnderOne";
  if (boxes.some((box) => box.inputMode === "numeric" && box.value.trim() && Number.isNaN(readNumber(box.value)))) return "errAmountShape";
  // A browser gives an empty value for a date it can't read, such as 31 February.
  const wrongDate = (box: HTMLInputElement) =>
    box.validity.badInput || (box.value !== "" && (Number(box.value.split("-")[0]) < 2000 || Number(box.value.split("-")[0]) > LAST_YEAR));
  return boxes.some((box) => box.type === "date" && wrongDate(box)) ? "errDateShape" : null;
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
