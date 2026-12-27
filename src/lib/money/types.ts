import type { ISODate } from "./dates";

/** All amounts are rupees. */
export type Flexibility = "fixed" | "reducible" | "stoppable";

/** Salary, rent, EMI: the same amount on the same day each month. */
export interface Recurring {
  id: string;
  name: string;
  direction: "in" | "out";
  amount: number;
  day: number;
  flexibility: Flexibility;
  /** Lowest the user would accept. Needed when `flexibility` is "reducible". */
  minAmount?: number;
  /** Last date it can fall on, such as a loan's final EMI. */
  endsOn?: ISODate;
}

/** One logged income or expense. */
export interface Entry {
  id: string;
  date: ISODate;
  direction: "in" | "out";
  category: string;
  amount: number;
  note?: string;
  /** One-off entries, such as breaks, don't count towards usual daily spending. */
  oneOff?: boolean;
}

/** Everyday spending in one category, averaged from logged entries. */
export interface Habit {
  id: string;
  name: string;
  perDay: number;
  flexibility: Flexibility;
  minPerDay?: number;
}

export interface Goal {
  id: string;
  name: string;
  target: number;
  /** Money already set aside. It is not part of `MoneyState.balance`. */
  saved: number;
  wantedBy: ISODate;
  /** Share of monthly savings, relative to the other goals. */
  share: number;
}

/** Money due once, on a known date: a customer's payment, a supplier's advance, a week's delivery earnings. */
export interface Dated {
  id: string;
  name: string;
  direction: "in" | "out";
  amount: number;
  date: ISODate;
  /** Something is stopping it, such as a missing paper. Held income isn't counted until that is fixed. */
  held?: boolean;
}

export interface MoneyState {
  today: ISODate;
  /** Spendable balance after everything dated today or earlier. */
  balance: number;
  minimumBalance: number;
  recurring: Recurring[];
  /** Missing in numbers saved before this existed. */
  dated?: Dated[];
  habits: Habit[];
  reserve: { target: number; saved: number };
  goals: Goal[];
  /** Moved from balance to the reserve and goals each month. */
  monthlySaving: number;
  savingDay: number;
}

export interface Payment {
  date: ISODate;
  amount: number;
}

/** Stop or reduce one flexible item, starting tomorrow. */
export interface Cut {
  id: string;
  name: string;
  kind: "stop" | "reduce";
  savedPerMonth: number;
}
