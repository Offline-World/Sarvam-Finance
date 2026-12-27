import { addDays } from "./dates";
import type { MoneyState } from "./types";

/** Check a loaded snapshot before passing it to the money engine. */
export function validateMoneyState(value: unknown): asserts value is MoneyState {
  const state = record(value, "moneyState");
  checkDate(state.today, "today");
  checkAmount(state.balance, "balance", true);
  checkAmount(state.minimumBalance, "minimumBalance");
  checkAmount(state.monthlySaving, "monthlySaving");
  checkDay(state.savingDay, "savingDay");

  const reserve = record(state.reserve, "reserve");
  checkAmount(reserve.target, "reserve.target");
  checkAmount(reserve.saved, "reserve.saved");

  const spendingIds = new Map<string, string>();
  list(state.recurring, "recurring").forEach((row, index) => {
    const path = `recurring[${index}]`;
    const item = record(row, path);
    checkId(item.id, `${path}.id`, spendingIds);
    checkName(item.name, `${path}.name`);
    if (item.direction !== "in" && item.direction !== "out") {
      invalid(`${path}.direction`, 'must be "in" or "out"');
    }
    const amount = checkAmount(item.amount, `${path}.amount`);
    checkDay(item.day, `${path}.day`);
    checkFlexibility(item.flexibility, `${path}.flexibility`);
    if (item.minAmount !== undefined) checkMinimum(item.minAmount, amount, `${path}.minAmount`);
    if (item.endsOn !== undefined) checkDate(item.endsOn, `${path}.endsOn`);
  });

  if (state.dated !== undefined) {
    const datedIds = new Map<string, string>();
    list(state.dated, "dated").forEach((row, index) => {
      const path = `dated[${index}]`;
      const item = record(row, path);
      checkId(item.id, `${path}.id`, datedIds);
      checkName(item.name, `${path}.name`);
      if (item.direction !== "in" && item.direction !== "out") invalid(`${path}.direction`, 'must be "in" or "out"');
      checkAmount(item.amount, `${path}.amount`);
      checkDate(item.date, `${path}.date`);
      if (item.held !== undefined && typeof item.held !== "boolean") invalid(`${path}.held`, "must be true or false");
    });
  }

  list(state.habits, "habits").forEach((row, index) => {
    const path = `habits[${index}]`;
    const item = record(row, path);
    checkId(item.id, `${path}.id`, spendingIds);
    checkName(item.name, `${path}.name`);
    const amount = checkAmount(item.perDay, `${path}.perDay`);
    checkFlexibility(item.flexibility, `${path}.flexibility`);
    if (item.minPerDay !== undefined) checkMinimum(item.minPerDay, amount, `${path}.minPerDay`);
  });

  const goalIds = new Map<string, string>();
  list(state.goals, "goals").forEach((row, index) => {
    const path = `goals[${index}]`;
    const goal = record(row, path);
    checkId(goal.id, `${path}.id`, goalIds);
    checkName(goal.name, `${path}.name`);
    checkAmount(goal.target, `${path}.target`);
    checkAmount(goal.saved, `${path}.saved`);
    checkAmount(goal.share, `${path}.share`);
    checkDate(goal.wantedBy, `${path}.wantedBy`);
  });
}

function invalid(path: string, reason: string): never {
  throw new Error(`${path} ${reason}`);
}

function record(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    invalid(path, "must be an object");
  }
  return value as Record<string, unknown>;
}

function list(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) invalid(path, "must be an array");
  return value;
}

function checkId(value: unknown, path: string, seen: Map<string, string>): void {
  if (typeof value !== "string" || value.trim() === "") invalid(path, "must be a nonempty ID");
  const firstPath = seen.get(value);
  if (firstPath !== undefined) invalid(path, `duplicates ${firstPath}`);
  seen.set(value, path);
}

function checkName(value: unknown, path: string): void {
  if (typeof value !== "string") invalid(path, "must be text");
}

function checkAmount(value: unknown, path: string, allowNegative = false): number {
  if (typeof value !== "number" || !Number.isFinite(value)) invalid(path, "must be a finite number");
  if (!allowNegative && value < 0) invalid(path, "must be zero or more");
  return value;
}

function checkMinimum(value: unknown, amount: number, path: string): void {
  if (checkAmount(value, path) > amount) invalid(path, "must be no more than the amount");
}

function checkDay(value: unknown, path: string): void {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 31) {
    invalid(path, "must be a whole number from 1 to 31");
  }
}

function checkDate(value: unknown, path: string): void {
  if (typeof value !== "string") invalid(path, "must be a real YYYY-MM-DD date");
  try {
    addDays(value, 0); // Use the same calendar parser as the forecast.
  } catch {
    invalid(path, "must be a real YYYY-MM-DD date");
  }
}

function checkFlexibility(value: unknown, path: string): void {
  if (value !== "fixed" && value !== "reducible" && value !== "stoppable") {
    invalid(path, 'must be "fixed", "reducible", or "stoppable"');
  }
}
