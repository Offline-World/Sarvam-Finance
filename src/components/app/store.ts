import { useSyncExternalStore } from "react";
import type { Language } from "@/i18n";
import type { ISODate } from "@/lib/money/dates";
import { SAMPLE_TODAY, sampleEntries, sampleState } from "@/lib/money/sample";
import type { Cut, Entry, MoneyState } from "@/lib/money/types";
import type { TaxFigure } from "@/documents/payslip-figures";
import type { Reply, Understood } from "../ask/understand";

/**
 * Everything the app remembers, kept in this browser only.
 *
 * This stands in for the backend. When GET /api/state exists, `load` and `save` are the two places to change.
 */
export interface AppState {
  language: Language;
  mode: "sample" | "own";
  /** False until the person edits anything, so an untouched sample can be replaced by a newer one. */
  edited: boolean;
  core: MoneyState;
  entries: Entry[];
  /** Cuts and ideas the person added to their plan. */
  kept: KeptCut[];
  /** Unplanned payments already made, for the calendar. */
  paid: { date: ISODate; amount: number }[];
  ideas: Idea[];
  papers: Paper[];
  turns: Turn[];
}

export type KeptCut = Omit<Cut, "kind"> & { kind: Cut["kind"] | "idea"; itemId: string };

export interface Idea {
  id: string;
  name: string;
  itemId: string;
  perMonth: number;
}

export const payslipFields = ["net", "paidOn", "gross", "basic", "hra", "deductions", "epf", "tax", "tds"] as const;
export type PaperField = (typeof payslipFields)[number] | TaxFigure;

export interface Paper {
  id: string;
  title: string;
  sample: boolean;
  /** An income tax return. Anything else is a payslip. */
  kind?: "tax";
  status: "needs_review" | "ready";
  /** Only what is on the paper. A confirmed payslip always has take-home pay and its date, and a tax return has taxable income. */
  fields: Partial<Record<PaperField, string>>;
  /** The month it pays for: "2026-11". */
  month?: string;
  /** The financial year of a tax return: "2025-26". */
  year?: string;
  /** AI read these from the file. Otherwise the person typed them in. */
  read?: boolean;
  /** Numbers the AI was least sure of. */
  unsure?: PaperField[];
  /** The hard-to-read field was compared with the paper. */
  checked: boolean;
}

export interface Turn {
  id: string;
  question: string;
  /** Goals, bills and papers the person attached to the question. */
  mentions: string[];
  /** Their numbers when they asked, so an old answer never changes. */
  state: MoneyState;
  result: Understood;
  /** The sentence from the server, for as long as it still matches the card. */
  reply?: Reply;
  /** What read the question. Missing when a button gave the answer directly. */
  readBy?: "ai" | "words";
  pick?: string;
  outcome?: "applied" | "dismissed";
}

const KEY = "sarvam-finance";
const MAX_TURNS = 30;

/** Today in India, whatever clock the device uses. */
export function todayInIndia(): ISODate {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

export function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function sampleApp(language: Language = "en"): AppState {
  return {
    language,
    mode: "sample",
    edited: false,
    core: sampleState(SAMPLE_TODAY),
    entries: sampleEntries(SAMPLE_TODAY),
    kept: [],
    paid: [],
    ideas: [],
    papers: [],
    turns: [],
  };
}

function load(): AppState {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as AppState | null;
    if (!saved?.core) return sampleApp();
    if (saved.mode === "sample" && !saved.edited && saved.core.today !== SAMPLE_TODAY)
      return sampleApp(saved.language);
    return { ...sampleApp(saved.language), ...saved };
  } catch {
    return sampleApp();
  }
}

function save(state: AppState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Private windows can refuse storage. The app still works until the tab closes.
  }
}

export interface Toast {
  id: string;
  message: string;
  canUndo: boolean;
}

let app: AppState | null = null;
let undoTo: AppState | null = null;
let toast: Toast | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

function current(): AppState {
  return (app ??= load());
}

/** Null on the server and during the first render, because the numbers live in the browser. */
export function useAppState(): AppState | null {
  return useSyncExternalStore(subscribe, current, () => null);
}

export function useToast(): Toast | null {
  return useSyncExternalStore(
    subscribe,
    () => toast,
    () => null,
  );
}

export function getApp(): AppState {
  return current();
}

/** The latest day an expense can be logged for. The sample stays on its own day. */
export function lastDay({ mode, core }: AppState): ISODate {
  return mode === "own" ? todayInIndia() : core.today;
}

/** A balance someone typed in already includes everything they paid before that day. */
export function changesBalance({ mode, core }: AppState, date: ISODate): boolean {
  return mode === "sample" || date >= core.today;
}

/** Change what is remembered. With a message, it also offers Undo. */
export function update(change: (draft: AppState) => void, message?: string) {
  const before = current();
  const draft = structuredClone(before);
  change(draft);
  draft.turns = draft.turns.slice(-MAX_TURNS);
  app = draft;
  if (message) {
    draft.edited = true;
    undoTo = before;
    toast = { id: newId(), message, canUndo: true };
  }
  save(draft);
  notify();
}

export function replaceApp(next: AppState, message?: string) {
  app = next;
  undoTo = null;
  toast = message ? { id: newId(), message, canUndo: false } : null;
  save(next);
  notify();
}

export function undo() {
  if (!undoTo) return;
  // Keep the language chosen since then: undo is about money.
  app = { ...undoTo, language: current().language };
  undoTo = null;
  toast = null;
  save(app);
  notify();
}

export function showToast(message: string) {
  toast = { id: newId(), message, canUndo: false };
  notify();
}

export function hideToast() {
  toast = null;
  notify();
}
