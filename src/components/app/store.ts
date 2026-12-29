import { useSyncExternalStore } from "react";
import { LANGUAGES, type Language } from "@/i18n/languages";
import { addDays, type ISODate } from "@/lib/money/dates";
import {
  ORDER_PAPER_KINDS,
  sampleOrders,
  syncHeldPayments,
  withPaperStatus,
  type Order,
  type OrderPaper,
  type OrderPaperKind,
} from "@/lib/money/orders";
import { SHOWN_ROLES, type ShownRole } from "@/lib/money/roles";
import { SAMPLE_TODAY, sampleEntries } from "@/lib/money/sample";
import { sampleStateOn } from "@/lib/money/samples";
import type { Cut, Entry, MoneyState } from "@/lib/money/types";
import { validateMoneyState } from "@/lib/money/validate";
import type { TaxFigure } from "@/documents/payslip-figures";
import type { Reply, Understood } from "../ask/understand";
import type { PayoutPaper } from "../pages/payout-papers";

export type { Order };

/**
 * Everything the app remembers, kept in this browser only.
 *
 * Each role has its own copy under its own key, so a shop's numbers never mix with a home's.
 * This stands in for the backend. When GET /api/state exists, `load` and `save` are the two places to change.
 */
export interface AppState {
  /** Whose numbers these are. It also decides where they are saved. */
  role: ShownRole;
  language: Language;
  mode: "sample" | "own";
  /** False until the person edits anything, so an untouched sample can be replaced by a newer one. */
  edited: boolean;
  core: MoneyState;
  entries: Entry[];
  /** Cuts and ideas the person added to their plan. */
  kept: KeptCut[];
  /** What was saved up to and including a day, before a new plan changed it. Earliest first. */
  savingBefore?: ({ through: ISODate } & Pick<MoneyState, "monthlySaving" | "savingDay">)[];
  /** The bills and pay as they were up to and including a day, before a change. Earliest first. */
  billsBefore?: ({ through: ISODate } & Pick<MoneyState, "recurring">)[];
  /** Unplanned payments already made, for the calendar. */
  paid: { date: ISODate; amount: number }[];
  ideas: Idea[];
  papers: Paper[];
  /** Business only: what each buyer ordered, and the papers they pay against. */
  orders: Order[];
  /** Business only, and apart from `papers`, so nothing that reads payslips ever sees them. */
  businessPapers: BusinessPaper[];
  /** Delivery only, and apart from `papers` for the same reason. */
  payouts: PayoutPaper[];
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

export type BusinessField =
  | "orderNumber"
  | "invoiceNumber"
  | "buyer"
  | "date"
  | "dueDate"
  | "receivedOn"
  | "total"
  | "daysToPay";

/** A purchase order, invoice or delivery proof. It counts for an order only once it is "ready". */
export interface BusinessPaper {
  id: string;
  title: string;
  sample: boolean;
  kind: OrderPaperKind;
  status: "needs_review" | "ready";
  /** Only what is on the paper, as the boxes hold it. */
  fields: Partial<Record<BusinessField, string>>;
  /** Delivery proof: what the person said. Missing until they do. */
  signed?: boolean;
  /** Delivery proof: what the AI saw. Null when it couldn't tell. */
  signedRead?: boolean | null;
  /** AI read these from the file. Otherwise the person typed them in. */
  read?: boolean;
  /** What the AI was least sure of. */
  unsure?: (BusinessField | "signed")[];
}

export interface TranslatedTurn {
  question?: string;
  /** `from` is the answer it was made from, so an answer that changed is translated again. */
  reply?: { from: string; text: string; speech?: string };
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
  /** The page's language when they asked. In that language the question is shown as they wrote it. */
  language?: Language;
  /** The question and the answer in the languages the page has been switched to since. */
  translated?: Partial<Record<Language, TranslatedTurn>>;
  /** What read the question. Missing when a button gave the answer directly. */
  readBy?: "ai" | "words";
  pick?: string;
  /** The numbers were changed by hand after it was asked, so the question no longer says what is being answered. */
  changed?: boolean;
  outcome?: "applied" | "dismissed";
}

const KEY = "sarvam-finance";
const ROLE_KEY = "sarvam-finance-role";
const UNREADABLE_KEY = "sarvam-finance-unreadable";
const MAX_TURNS = 30;

/** Today in India, whatever clock the device uses. */
export function todayInIndia(): ISODate {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

export function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

const isShownRole = (value: unknown): value is ShownRole => (SHOWN_ROLES as readonly unknown[]).includes(value);

/** "me" keeps the key from before roles existed, so numbers saved then still open. */
const keyFor = (role: ShownRole) => (role === "me" ? KEY : `${KEY}:${role}`);

/** With only a language, it is the sample for the role that is open. */
export function sampleApp(language: Language): AppState;
export function sampleApp(role?: ShownRole, language?: Language): AppState;
export function sampleApp(first: ShownRole | Language = "me", second: Language = "en"): AppState {
  const [role, language] = isShownRole(first) ? [first, second] : [app?.role ?? "me", first];
  return sampleOn(todayInIndia(), role, language);
}

function sampleOn(day: ISODate, role: ShownRole, language: Language): AppState {
  return {
    role,
    language,
    mode: "sample",
    edited: false,
    core: sampleStateOn(role, day),
    entries: role === "me" ? sampleEntries(day) : [],
    kept: [],
    paid: [],
    ideas: [],
    papers: [],
    orders: role === "business" ? sampleOrders() : [],
    businessPapers: [],
    payouts: [],
    turns: [],
  };
}

/** Throws when the saved text can't be trusted. */
function parseSaved(text: string, role: ShownRole): AppState {
  const saved = JSON.parse(text) as Partial<AppState> | null;
  if (typeof saved !== "object" || saved === null) throw new Error("not an object");
  validateMoneyState(saved.core);
  if (saved.mode !== "sample" && saved.mode !== "own") throw new Error("mode is unknown");
  if (saved.language !== undefined && !LANGUAGES.includes(saved.language)) throw new Error("language is unknown");
  // Numbers saved before roles existed have none.
  if (saved.role !== undefined && saved.role !== role) throw new Error(`the numbers belong to ${saved.role}`);
  for (const name of ["entries", "kept", "paid", "ideas", "papers", "orders", "businessPapers", "payouts", "turns", "savingBefore", "billsBefore"] as const)
    if (saved[name] !== undefined && !Array.isArray(saved[name])) throw new Error(`${name} must be a list`);
  if (saved.orders?.some((order) => typeof order?.paymentId !== "string" || !Array.isArray(order.papers)))
    throw new Error("an order is incomplete");
  if (saved.businessPapers?.some((paper) => !ORDER_PAPER_KINDS.includes(paper?.kind) || typeof paper.fields !== "object" || !paper.fields))
    throw new Error("a business paper is incomplete");
  if (saved.payouts?.some((paper) => paper?.kind !== "payout" || typeof paper.fields !== "object" || !paper.fields))
    throw new Error("a payout statement is incomplete");
  const language = saved.language ?? "en";
  // Orders saved before they had an invoice number get the sample's, so a paper can still be checked against it.
  const orders = saved.orders?.map((order) => ({ invoiceNumber: sampleOrders().find(({ id }) => id === order.id)?.invoiceNumber, ...order }));
  return { ...sampleApp(role, language), ...saved, ...(orders && { orders }), language, role };
}

/** What is saved for a role. Text that can't be read gives the sample, and stays where it is. */
function load(role: ShownRole): { state: AppState; unreadable: boolean } {
  let text: string | null = null;
  try {
    text = localStorage.getItem(keyFor(role));
  } catch (error) {
    console.warn("This browser doesn't allow saved numbers, so nothing is remembered", error);
  }
  if (text === null) return { state: sampleApp(role), unreadable: false };
  try {
    const saved = parseSaved(text, role);
    const oldSample = saved.mode === "sample" && !saved.edited && saved.core.today !== todayInIndia();
    return { state: oldSample ? { ...sampleApp(role, saved.language), turns: saved.turns } : saved, unreadable: false };
  } catch (error) {
    console.error(`The saved numbers for ${role} can't be read, so they were left as they are`, error);
    return { state: sampleApp(role), unreadable: true };
  }
}

/** Always under the state's own role, whatever another tab has open. */
function save(state: AppState) {
  // Saving now would replace the numbers that couldn't be read.
  if (unreadable) return;
  write(keyFor(state.role), JSON.stringify(state));
}

function write(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (error) {
    // Private windows can refuse storage. The app still works until the tab closes.
    console.warn("This browser couldn't save", error);
    return false;
  }
}

/** The role that was open last. One we don't know opens "me", and is kept until the person chooses. */
function lastRole(): ShownRole {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(ROLE_KEY);
  } catch {
    // `load` says that storage is off.
  }
  if (saved === null || isShownRole(saved)) return saved ?? "me";
  console.warn("The saved role is unknown, so Me is open", saved);
  unknownRole = true;
  return "me";
}

export interface Toast {
  id: string;
  message: string;
  canUndo: boolean;
}

let app: AppState | null = null;
/** The open role has saved numbers that can't be read. Nothing is saved over them. */
let unreadable = false;
let unknownRole = false;
let undoTo: AppState | null = null;
let toast: Toast | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** What the server draws, and the first render in the browser. The page is built once for every day, so the day it shows can't be the real one yet. */
const FIRST_VISIT = sampleOn(SAMPLE_TODAY, "me", "en");

/** Whether this browser remembered something before the page opened. Read once: what is saved later is already on the page. */
let returning: boolean | null = null;
function isReturning(): boolean {
  if (returning === null)
    try {
      returning = [ROLE_KEY, ...SHOWN_ROLES.map(keyFor)].some((key) => localStorage.getItem(key) !== null);
    } catch {
      returning = false;
    }
  return returning;
}

/** False on the server and during the first render. */
export function useReturning(): boolean {
  return useSyncExternalStore(subscribe, isReturning, () => false);
}

function current(): AppState {
  if (!app && !isReturning()) app = sampleApp("me", "en");
  if (!app) open(lastRole());
  return app!;
}

function open(role: ShownRole) {
  const loaded = load(role);
  app = loaded.state;
  unreadable = loaded.unreadable;
}

/** Today in India once the page is running. The server draws the samples' own day, because the page is built once for every day. */
export function useToday(): ISODate {
  return useSyncExternalStore(subscribe, todayInIndia, () => SAMPLE_TODAY);
}

/** The first visit's sample on the server and during the first render, because the numbers live in the browser. */
export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, current, () => FIRST_VISIT);
}

/** Something saved in this browser that couldn't be used, so the page can say so. */
export type StorageTrouble = "numbers" | "role";

export function getStorageTrouble(): StorageTrouble | null {
  current();
  return unreadable ? "numbers" : unknownRole ? "role" : null;
}

export function useStorageTrouble(): StorageTrouble | null {
  return useSyncExternalStore(subscribe, getStorageTrouble, () => null);
}

/** Whether a role shows the person's own numbers, whether or not it is the one that is open. */
export function hasOwnNumbers(role: ShownRole): boolean {
  return (role === current().role ? current() : load(role).state).mode === "own";
}

/** The same as a question to ask while drawing. The server knows of none. */
export function useOwnNumbers(): (role: ShownRole) => boolean {
  const own = useSyncExternalStore(
    subscribe,
    () => SHOWN_ROLES.filter(hasOwnNumbers).join(" "),
    () => "",
  );
  return (role) => own.split(" ").includes(role);
}

/** Open another role's numbers, and remember the choice. The language stays the same. */
export function switchRole(role: ShownRole) {
  const { role: from, language } = current();
  write(ROLE_KEY, role);
  unknownRole = false;
  if (role !== from) {
    open(role);
    // Undo and its message belong to the numbers that were just closed.
    undoTo = null;
    toast = null;
    if (app!.language !== language) {
      app = { ...app!, language };
      save(app);
    }
  }
  notify();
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

/** The latest day an expense can be logged for. A sample someone has changed stays on the day they opened it. */
export function lastDay({ mode, core }: AppState): ISODate {
  return mode === "own" ? todayInIndia() : core.today;
}

/** Own numbers from an earlier day: the forecast has already taken out the usual spending since then. */
export function balanceIsOld({ mode, core }: AppState, today: ISODate): boolean {
  return mode === "own" && core.today < today;
}

/** A balance someone saves is true as of now, so their forecast starts from today. The sample keeps its date. */
export function setBalance(draft: AppState, balance: number) {
  Object.assign(draft.core, { balance, today: lastDay(draft) });
}

/** A balance someone typed in already includes everything they paid before that day. */
export function changesBalance({ mode, core }: AppState, date: ISODate): boolean {
  return mode === "sample" || date >= core.today;
}

/** For work that began in a role the person may have left since, such as reading a paper. */
export function updateIn(role: ShownRole, change: (draft: AppState) => void) {
  if (role === current().role) return update(change);
  const saved = load(role);
  // `load` has logged why, and the person is told when they open that role.
  if (saved.unreadable) return;
  change(saved.state);
  write(keyFor(role), JSON.stringify(saved.state));
}

/** Change what is remembered. With a message, it also offers Undo. */
export function update(change: (draft: AppState) => void, message?: string) {
  const before = current();
  const draft = structuredClone(before);
  change(draft);
  keepHistory(before, draft);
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

/** A changed bill, pay or saving counts from today. The days before it keep what they had. */
function keepHistory(before: AppState, draft: AppState) {
  const through = addDays(lastDay(draft), -1);
  // After a second change on the same day, the days before both still have what they had before the first.
  const isNew = (kept: { through: ISODate }[] = []) => (kept.at(-1)?.through ?? "") < through;
  const { recurring, monthlySaving, savingDay } = before.core;
  if (JSON.stringify(recurring) !== JSON.stringify(draft.core.recurring) && isNew(draft.billsBefore))
    draft.billsBefore = [...(draft.billsBefore ?? []), { through, recurring }];
  // An accepted plan has already recorded its own, so nothing is added for it here.
  if ((monthlySaving !== draft.core.monthlySaving || savingDay !== draft.core.savingDay) && isNew(draft.savingBefore))
    draft.savingBefore = [...(draft.savingBefore ?? []), { through, monthlySaving, savingDay }];
}

/** A paper arrived, or turned out to be missing. The order's payment is held or released to match. */
export function markPaper(orderId: string, kind: OrderPaper["kind"], status: OrderPaper["status"], message: string) {
  update((draft) => {
    draft.orders = draft.orders.map((order) => (order.id === orderId ? withPaperStatus(order, kind, status) : order));
    draft.core = syncHeldPayments(draft.core, draft.orders);
  }, message);
}

/** Start again with other numbers. Any that couldn't be read are kept as a copy first. */
export function replaceApp(next: AppState, message?: string) {
  if (getStorageTrouble() === "numbers") unreadable = !keepUnreadable(next.role);
  app = next;
  undoTo = null;
  toast = message ? { id: newId(), message, canUndo: false } : null;
  save(next);
  notify();
}

function keepUnreadable(role: ShownRole): boolean {
  const text = localStorage.getItem(keyFor(role));
  return text === null || write(`${UNREADABLE_KEY}:${role}:${Date.now()}`, text);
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
